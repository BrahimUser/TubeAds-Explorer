import prisma from '../config/prisma.js';
import { env } from '../config/env.js';
import bcrypt from 'bcrypt';

const AI_USER_ID = env.aiDraft.systemUserId;
const AI_PHONE = env.aiDraft.systemUserPhone;

/**
 * Ensure the system AI draft user exists (idempotent). Returns user id.
 */
export async function ensureAiDraftSystemUser() {
  const existing = await prisma.user.findUnique({ where: { id: AI_USER_ID } });
  if (existing) return existing.id;

  const byPhone = await prisma.user.findUnique({ where: { phoneNumber: AI_PHONE } });
  if (byPhone) return byPhone.id;

  const passwordHash = await bcrypt.hash(`ai-draft-${AI_USER_ID}`, 10);
  const created = await prisma.user.create({
    data: {
      id: AI_USER_ID,
      phoneNumber: AI_PHONE,
      passwordHash,
      displayName: 'AI Draft Bot',
      role: 'USER',
      isPro: false,
      shopName: 'AI Drafts',
      shopDescription: 'System account for AI-generated listing drafts awaiting admin moderation.',
      authProvider: 'system_ai_draft',
    },
  });
  return created.id;
}

export function isAiDraftOwnerId(ownerId) {
  return Boolean(ownerId) && ownerId === AI_USER_ID;
}

export { AI_USER_ID };
