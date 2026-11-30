import crypto from 'crypto';
import bcrypt from 'bcrypt';
import { env } from '../config/env.js';
import { listingClaimRepository } from '../repositories/listingClaimRepository.js';
import { listingRepository } from '../repositories/listingRepository.js';
import { userRepository } from '../repositories/userRepository.js';
import { isAiDraftOwnerId } from '../ai/ensureAiDraftUser.js';
import { issueSession } from './authService.js';
import {
  AuthenticationError,
  NotFoundError,
  ValidationError,
} from '../utils/AppError.js';
import { hashToken } from '../utils/jwt.js';
import { mapListing } from '../utils/mappers.js';
import { validateMoroccoPhone } from '../utils/phone.js';

const CLAIM_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const SALT_ROUNDS = 12;

function frontendBaseUrl() {
  return String(env.oauth.frontendUrl || env.corsOrigin || 'http://localhost:3000').replace(
    /\/+$/,
    '',
  );
}

function claimUrlForToken(rawToken) {
  return `${frontendBaseUrl()}/claim/${encodeURIComponent(rawToken)}`;
}

function buildListingPatch(body = {}) {
  const patch = {};
  if (body.title !== undefined) patch.title = String(body.title).trim();
  if (body.description !== undefined) patch.description = body.description;
  if (body.priceCents !== undefined) patch.priceCents = body.priceCents;
  if (body.currency !== undefined) patch.currency = body.currency;
  if (body.category !== undefined) patch.category = body.category;
  if (body.city !== undefined) patch.city = body.city;
  return patch;
}

async function loadValidClaimRecord(rawToken) {
  const token = String(rawToken || '').trim();
  if (!token) throw new NotFoundError('Claim link not found');

  const record = await listingClaimRepository.findByHash(hashToken(token));
  if (!record) throw new NotFoundError('Claim link not found');
  if (record.usedAt) throw new ValidationError('This claim link has already been used.');
  if (record.expiresAt.getTime() < Date.now()) {
    throw new ValidationError('This claim link has expired.');
  }
  if (!record.listing || !isAiDraftOwnerId(record.listing.ownerId)) {
    throw new ValidationError('This listing is no longer available to claim.');
  }
  return record;
}

export const listingClaimService = {
  /**
   * Issue a one-time claim URL for an AI-draft listing. Invalidates prior unused tokens.
   * @returns {Promise<string|null>} claimUrl or null when not an AI draft
   */
  async issueClaimUrl(listingId, ownerId) {
    if (!listingId || !isAiDraftOwnerId(ownerId)) return null;

    await listingClaimRepository.deleteUnusedForListing(listingId);
    const rawToken = crypto.randomBytes(32).toString('hex');
    await listingClaimRepository.create({
      listingId,
      tokenHash: hashToken(rawToken),
      expiresAt: new Date(Date.now() + CLAIM_TTL_MS),
    });
    return claimUrlForToken(rawToken);
  },

  async getByToken(rawToken) {
    const record = await loadValidClaimRecord(rawToken);
    return {
      listing: mapListing(record.listing),
      expiresAt: record.expiresAt.toISOString(),
    };
  },

  async claimByToken(rawToken, body = {}) {
    const record = await loadValidClaimRecord(rawToken);
    const listing = record.listing;

    if (!body.password || String(body.password).length < 6) {
      throw new ValidationError('Password must be at least 6 characters.');
    }
    let phoneNumber;
    try {
      phoneNumber = validateMoroccoPhone(body.phone);
    } catch {
      throw new ValidationError('Invalid phone number.');
    }
    if (phoneNumber === env.aiDraft.systemUserPhone) {
      throw new ValidationError('This phone number cannot claim a listing.');
    }

    const patch = buildListingPatch(body);
    if (patch.title !== undefined && !patch.title) {
      throw new ValidationError('Title is required.');
    }

    let user = await userRepository.findByPhone(phoneNumber);
    if (user) {
      if (!user.passwordHash) {
        throw new ValidationError('This phone number is already registered.');
      }
      const valid = await bcrypt.compare(String(body.password), user.passwordHash);
      if (!valid) throw new AuthenticationError('Wrong phone number or password.');
    } else {
      const passwordHash = await bcrypt.hash(String(body.password), SALT_ROUNDS);
      user = await userRepository.create({
        phoneNumber,
        passwordHash,
        displayName: phoneNumber,
        authProvider: 'phone_password',
      });
    }

    // Re-check listing still AI-owned before transfer
    const fresh = await listingRepository.findById(listing.id);
    if (!fresh || !isAiDraftOwnerId(fresh.ownerId)) {
      throw new ValidationError('This listing is no longer available to claim.');
    }

    const updateData = { ...patch, ownerId: user.id };
    let updated = await listingRepository.update(listing.id, updateData);
    await listingClaimRepository.markUsed(record.id);

    const session = await issueSession(user);
    return {
      listing: mapListing(updated),
      ...session,
    };
  },
};
