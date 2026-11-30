import { OAUTH_ERROR } from './oauthConstants.js';

const PROVIDER_CANCEL_ERRORS = new Set(['access_denied', 'user_denied', 'cancelled']);

/**
 * Map provider callback query / internal failures to a short public error code.
 * Never includes secrets or raw provider descriptions.
 */
export function mapOAuthCallbackError({ error, code } = {}) {
  const providerError = String(error || '').trim().toLowerCase();
  if (providerError) {
    if (PROVIDER_CANCEL_ERRORS.has(providerError)) return OAUTH_ERROR.cancelled;
    if (providerError === OAUTH_ERROR.notConfigured) return OAUTH_ERROR.notConfigured;
    if (providerError === OAUTH_ERROR.invalidProvider) return OAUTH_ERROR.invalidProvider;
    if (providerError === OAUTH_ERROR.invalidState) return OAUTH_ERROR.invalidState;
    if (providerError === OAUTH_ERROR.missingCode) return OAUTH_ERROR.missingCode;
    if (providerError === OAUTH_ERROR.profileUnavailable) return OAUTH_ERROR.profileUnavailable;
    return OAUTH_ERROR.oauthFailed;
  }
  if (!code) return OAUTH_ERROR.missingCode;
  return null;
}

export function publicOAuthErrorCode(err) {
  if (!err) return OAUTH_ERROR.oauthFailed;
  if (typeof err.oauthErrorCode === 'string' && err.oauthErrorCode) {
    return err.oauthErrorCode;
  }
  return OAUTH_ERROR.oauthFailed;
}

export class OAuthFlowError extends Error {
  constructor(oauthErrorCode, message = 'OAuth login failed') {
    super(message);
    this.name = 'OAuthFlowError';
    this.oauthErrorCode = oauthErrorCode || OAUTH_ERROR.oauthFailed;
  }
}
