/**
 * Google / Facebook OAuth2 via the Express API.
 * The browser is redirected to the API, then back to /oauth/callback with a one-time code.
 */
import api, { setTokens, unwrap } from '../api/client';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:3002/api';

export const OAUTH_PROVIDERS = ['google', 'facebook'];

export function getOAuthStartUrl(provider) {
  const name = String(provider || '').toLowerCase();
  return `${API_URL}/auth/oauth/${encodeURIComponent(name)}`;
}

export function startOAuthLogin(provider) {
  window.location.href = getOAuthStartUrl(provider);
}

export async function fetchOAuthProviders() {
  const res = await api.get('/auth/oauth/providers');
  const data = unwrap(res) || {};
  return {
    google: data.google !== false,
    facebook: data.facebook !== false,
  };
}

export async function completeOAuthLogin(code) {
  const res = await api.post('/auth/oauth/complete', { code });
  const data = unwrap(res);
  setTokens({ accessToken: data.accessToken, refreshToken: data.refreshToken });
  return {
    uid: data.user?.id || data.user?.uid,
    id: data.user?.id || data.user?.uid,
    phoneNumber: data.user?.phoneNumber || null,
    displayName: data.user?.displayName || data.user?.email || '',
    email: data.user?.email || null,
  };
}

export function mapOAuthCallbackError(errorCode) {
  const code = String(errorCode || '').trim().toLowerCase();
  if (!code) return null;
  if (code === 'cancelled' || code === 'access_denied' || code === 'user_denied') {
    return 'cancelled';
  }
  if (code === 'not_configured') return 'not_configured';
  if (code === 'invalid_state' || code === 'missing_code' || code === 'profile_unavailable') {
    return 'oauth_failed';
  }
  return 'oauth_failed';
}

export function parseOAuthCallbackSearch(search) {
  const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
  const error = mapOAuthCallbackError(params.get('error'));
  const code = (params.get('code') || '').trim();
  return { error, code: error ? '' : code };
}
