import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { OAUTH_STATE_TTL_SECONDS } from './oauthConstants.js';

export function createOAuthState(secret, { provider }) {
  if (!secret) throw new Error('OAuth state secret is required');
  return jwt.sign(
    {
      typ: 'oauth_state',
      provider,
      nonce: crypto.randomBytes(16).toString('hex'),
    },
    secret,
    { expiresIn: OAUTH_STATE_TTL_SECONDS },
  );
}

export function verifyOAuthState(secret, state, expectedProvider) {
  if (!secret || !state) return null;
  try {
    const payload = jwt.verify(state, secret);
    if (payload?.typ !== 'oauth_state') return null;
    if (expectedProvider && payload.provider !== expectedProvider) return null;
    return payload;
  } catch {
    return null;
  }
}
