export const OAUTH_PROVIDERS = Object.freeze(['google', 'facebook']);

export const OAUTH_STATE_TTL_SECONDS = 10 * 60;
export const OAUTH_LOGIN_CODE_TTL_MS = 2 * 60 * 1000;

export const OAUTH_ERROR = Object.freeze({
  cancelled: 'cancelled',
  oauthFailed: 'oauth_failed',
  notConfigured: 'not_configured',
  invalidProvider: 'invalid_provider',
  invalidState: 'invalid_state',
  missingCode: 'missing_code',
  profileUnavailable: 'profile_unavailable',
});

export const FACEBOOK_GRAPH_VERSION = 'v21.0';

export function isOAuthProvider(value) {
  return OAUTH_PROVIDERS.includes(String(value || '').toLowerCase());
}

export function normalizeEmail(email) {
  const value = String(email || '').trim().toLowerCase();
  if (!value || !value.includes('@') || value.length > 255) return null;
  return value;
}

export function clipDisplayName(name, fallback = '') {
  const value = String(name || '').trim() || String(fallback || '').trim();
  return value.slice(0, 255);
}
