import { FACEBOOK_GRAPH_VERSION, normalizeEmail, clipDisplayName, OAUTH_ERROR } from '../oauthConstants.js';
import { OAuthFlowError } from '../oauthErrors.js';

export function buildFacebookAuthUrl({ appId, redirectUri, state }) {
  const url = new URL(`https://www.facebook.com/${FACEBOOK_GRAPH_VERSION}/dialog/oauth`);
  url.searchParams.set('client_id', appId);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('response_type', 'code');
  // Do not request `email` here. Meta now treats it as invalid unless it is
  // added under Use cases → Authentication and account creation. Developers
  // see a blocking "Invalid Scopes: email" page; login still works with
  // public_profile + Facebook user id. Email is read from Graph if granted.
  url.searchParams.set('scope', 'public_profile');
  url.searchParams.set('state', state);
  return url.toString();
}

export async function fetchFacebookProfile({ appId, appSecret, redirectUri, code, fetchImpl = fetch }) {
  const tokenUrl = new URL(`https://graph.facebook.com/${FACEBOOK_GRAPH_VERSION}/oauth/access_token`);
  tokenUrl.searchParams.set('client_id', appId);
  tokenUrl.searchParams.set('client_secret', appSecret);
  tokenUrl.searchParams.set('redirect_uri', redirectUri);
  tokenUrl.searchParams.set('code', code);

  const tokenRes = await fetchImpl(tokenUrl, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(15_000),
  });
  const tokenJson = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !tokenJson.access_token) {
    throw new OAuthFlowError(OAUTH_ERROR.oauthFailed, 'Facebook token exchange failed');
  }

  const profileUrl = new URL(`https://graph.facebook.com/${FACEBOOK_GRAPH_VERSION}/me`);
  profileUrl.searchParams.set('fields', 'id,name,email');
  profileUrl.searchParams.set('access_token', tokenJson.access_token);

  const profileRes = await fetchImpl(profileUrl, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(15_000),
  });
  const profile = await profileRes.json().catch(() => ({}));
  if (!profileRes.ok || !profile.id) {
    throw new OAuthFlowError(OAUTH_ERROR.profileUnavailable, 'Facebook profile unavailable');
  }

  const email = normalizeEmail(profile.email);
  return {
    provider: 'facebook',
    providerAccountId: String(profile.id),
    email,
    displayName: clipDisplayName(profile.name, email || ''),
  };
}
