import { normalizeEmail, clipDisplayName, OAUTH_ERROR } from '../oauthConstants.js';
import { OAuthFlowError } from '../oauthErrors.js';

export function buildGoogleAuthUrl({ clientId, redirectUri, state }) {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', 'openid email profile');
  url.searchParams.set('state', state);
  url.searchParams.set('prompt', 'select_account');
  url.searchParams.set('access_type', 'online');
  return url.toString();
}

export async function fetchGoogleProfile({ clientId, clientSecret, redirectUri, code, fetchImpl = fetch }) {
  const tokenRes = await fetchImpl('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const tokenJson = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !tokenJson.access_token) {
    throw new OAuthFlowError(OAUTH_ERROR.oauthFailed, 'Google token exchange failed');
  }

  const profileRes = await fetchImpl('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${tokenJson.access_token}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(15_000),
  });
  const profile = await profileRes.json().catch(() => ({}));
  if (!profileRes.ok || !profile.sub) {
    throw new OAuthFlowError(OAUTH_ERROR.profileUnavailable, 'Google profile unavailable');
  }

  const email = profile.email_verified === false ? null : normalizeEmail(profile.email);
  return {
    provider: 'google',
    providerAccountId: String(profile.sub),
    email,
    displayName: clipDisplayName(profile.name, email || ''),
  };
}
