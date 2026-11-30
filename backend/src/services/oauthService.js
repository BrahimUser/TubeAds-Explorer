import crypto from 'crypto';
import prisma from '../config/prisma.js';
import { env } from '../config/env.js';
import { userRepository } from '../repositories/userRepository.js';
import { oauthRepository } from '../repositories/oauthRepository.js';
import { issueSession } from './authService.js';
import { AuthenticationError, ValidationError } from '../utils/AppError.js';
import { hashToken } from '../utils/jwt.js';
import { createOAuthState, verifyOAuthState } from '../oauth/oauthState.js';
import { OAuthFlowError, mapOAuthCallbackError } from '../oauth/oauthErrors.js';
import {
  OAUTH_ERROR,
  OAUTH_LOGIN_CODE_TTL_MS,
  clipDisplayName,
  isOAuthProvider,
  normalizeEmail,
} from '../oauth/oauthConstants.js';
import { resolveOAuthUserAction, shouldUpdateDisplayName } from '../oauth/resolveOAuthUserAction.js';
import { buildGoogleAuthUrl, fetchGoogleProfile } from '../oauth/providers/google.js';
import { buildFacebookAuthUrl, fetchFacebookProfile } from '../oauth/providers/facebook.js';

function frontendCallbackUrl(params = {}) {
  const url = new URL('/oauth/callback', env.oauth.frontendUrl);
  for (const [key, value] of Object.entries(params)) {
    if (value) url.searchParams.set(key, String(value));
  }
  return url.toString();
}

function callbackRedirectUri(provider) {
  return `${env.apiBaseUrl.replace(/\/$/, '')}/api/auth/oauth/${provider}/callback`;
}

function isProviderConfigured(provider) {
  if (provider === 'google') {
    return Boolean(env.oauth.google.clientId && env.oauth.google.clientSecret);
  }
  if (provider === 'facebook') {
    return Boolean(env.oauth.facebook.appId && env.oauth.facebook.appSecret);
  }
  return false;
}

async function fetchProviderProfile(provider, code) {
  const redirectUri = callbackRedirectUri(provider);
  if (provider === 'google') {
    return fetchGoogleProfile({
      clientId: env.oauth.google.clientId,
      clientSecret: env.oauth.google.clientSecret,
      redirectUri,
      code,
    });
  }
  return fetchFacebookProfile({
    appId: env.oauth.facebook.appId,
    appSecret: env.oauth.facebook.appSecret,
    redirectUri,
    code,
  });
}

async function findOrCreateOAuthUser(profile) {
  const provider = profile.provider;
  const providerAccountId = profile.providerAccountId;
  const email = normalizeEmail(profile.email);
  const displayName = clipDisplayName(profile.displayName, email || '');

  const existingAccount = await oauthRepository.findAccount(provider, providerAccountId);
  const userByEmail = existingAccount?.user ? null : await oauthRepository.findUserByEmail(email);
  const action = resolveOAuthUserAction({
    account: existingAccount,
    userByEmail,
  });

  if (action.type === 'login') {
    return maybeUpdateLinkedUser(action.user, { email, displayName });
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const racedAccount = await tx.oAuthAccount.findUnique({
        where: { provider_providerAccountId: { provider, providerAccountId } },
        include: { user: true },
      });
      if (racedAccount?.user) return racedAccount.user;

      let user = action.type === 'link' ? action.user : null;
      if (!user && email) {
        user = await tx.user.findUnique({ where: { email } });
      }

      if (!user) {
        user = await tx.user.create({
          data: {
            email,
            displayName: displayName || email || provider,
            authProvider: provider,
            phoneNumber: null,
            passwordHash: null,
          },
        });
      } else {
        user = await updateLinkedUser(tx, user, { email, displayName });
      }

      await tx.oAuthAccount.create({
        data: { userId: user.id, provider, providerAccountId },
      });
      return user;
    });
  } catch (err) {
    if (err?.code === 'P2002') {
      const account = await oauthRepository.findAccount(provider, providerAccountId);
      if (account?.user) return account.user;
      if (email) {
        const existing = await oauthRepository.findUserByEmail(email);
        if (existing) {
          try {
            await oauthRepository.createAccount({
              userId: existing.id,
              provider,
              providerAccountId,
            });
          } catch (linkErr) {
            if (linkErr?.code !== 'P2002') throw linkErr;
          }
          return existing;
        }
      }
    }
    throw err;
  }
}

async function maybeUpdateLinkedUser(user, { email, displayName }) {
  const data = {};
  if (!user.email && email) data.email = email;
  if (shouldUpdateDisplayName(user, displayName)) data.displayName = displayName;
  if (!Object.keys(data).length) return user;
  return userRepository.update(user.id, data);
}

async function updateLinkedUser(tx, user, { email, displayName }) {
  const data = {};
  if (!user.email && email) data.email = email;
  if (shouldUpdateDisplayName(user, displayName)) data.displayName = displayName;
  if (!Object.keys(data).length) return user;
  return tx.user.update({ where: { id: user.id }, data });
}

async function issueLoginCode(userId) {
  await oauthRepository.deleteExpiredLoginCodes();
  const code = crypto.randomBytes(32).toString('hex');
  await oauthRepository.createLoginCode({
    userId,
    codeHash: hashToken(code),
    expiresAt: new Date(Date.now() + OAUTH_LOGIN_CODE_TTL_MS),
  });
  return code;
}

export const oauthService = {
  listEnabledProviders() {
    return {
      google: isProviderConfigured('google'),
      facebook: isProviderConfigured('facebook'),
    };
  },

  frontendCallbackUrl,

  getAuthorizationUrl(provider) {
    const name = String(provider || '').toLowerCase();
    if (!isOAuthProvider(name)) {
      throw new OAuthFlowError(OAUTH_ERROR.invalidProvider, 'Unknown OAuth provider');
    }
    if (!isProviderConfigured(name)) {
      throw new OAuthFlowError(OAUTH_ERROR.notConfigured, 'OAuth provider is not configured');
    }
    const state = createOAuthState(env.oauth.stateSecret, { provider: name });
    const redirectUri = callbackRedirectUri(name);
    if (name === 'google') {
      return buildGoogleAuthUrl({
        clientId: env.oauth.google.clientId,
        redirectUri,
        state,
      });
    }
    return buildFacebookAuthUrl({
      appId: env.oauth.facebook.appId,
      redirectUri,
      state,
    });
  },

  async handleCallback({ provider, code, state, error }) {
    const name = String(provider || '').toLowerCase();
    const mapped = mapOAuthCallbackError({ error, code });
    if (mapped) {
      throw new OAuthFlowError(mapped, 'OAuth callback rejected');
    }
    if (!isOAuthProvider(name)) {
      throw new OAuthFlowError(OAUTH_ERROR.invalidProvider, 'Unknown OAuth provider');
    }
    if (!isProviderConfigured(name)) {
      throw new OAuthFlowError(OAUTH_ERROR.notConfigured, 'OAuth provider is not configured');
    }
    const payload = verifyOAuthState(env.oauth.stateSecret, state, name);
    if (!payload) {
      throw new OAuthFlowError(OAUTH_ERROR.invalidState, 'Invalid OAuth state');
    }

    const profile = await fetchProviderProfile(name, code);
    if (!profile?.providerAccountId) {
      throw new OAuthFlowError(OAUTH_ERROR.profileUnavailable, 'OAuth profile unavailable');
    }

    const user = await findOrCreateOAuthUser(profile);
    return issueLoginCode(user.id);
  },

  async completeLogin(code) {
    const raw = String(code || '').trim();
    if (!raw) {
      throw new ValidationError('OAuth login code is required');
    }
    await oauthRepository.deleteExpiredLoginCodes();
    const record = await oauthRepository.findLoginCodeByHash(hashToken(raw));
    if (!record?.user || record.expiresAt <= new Date()) {
      if (record) {
        try {
          await oauthRepository.deleteLoginCode(record.id);
        } catch {
          /* already consumed */
        }
      }
      throw new AuthenticationError('Invalid or expired OAuth login code');
    }
    await oauthRepository.deleteLoginCode(record.id);
    return issueSession(record.user);
  },
};
