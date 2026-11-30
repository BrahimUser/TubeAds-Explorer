import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mapOAuthCallbackError, publicOAuthErrorCode, OAuthFlowError } from './oauthErrors.js';
import { OAUTH_ERROR, normalizeEmail, isOAuthProvider, clipDisplayName } from './oauthConstants.js';

describe('mapOAuthCallbackError', () => {
  it('maps provider cancel errors', () => {
    assert.equal(mapOAuthCallbackError({ error: 'access_denied' }), OAUTH_ERROR.cancelled);
    assert.equal(mapOAuthCallbackError({ error: 'user_denied' }), OAUTH_ERROR.cancelled);
  });

  it('maps missing code when the user did not complete the flow', () => {
    assert.equal(mapOAuthCallbackError({}), OAUTH_ERROR.missingCode);
    assert.equal(mapOAuthCallbackError({ code: '' }), OAUTH_ERROR.missingCode);
  });

  it('returns null when a code is present and there is no error', () => {
    assert.equal(mapOAuthCallbackError({ code: 'abc' }), null);
  });

  it('maps unknown provider errors to oauth_failed', () => {
    assert.equal(mapOAuthCallbackError({ error: 'server_error' }), OAUTH_ERROR.oauthFailed);
  });
});

describe('publicOAuthErrorCode', () => {
  it('never leaks internal messages', () => {
    assert.equal(publicOAuthErrorCode(new Error('client_secret leaked')), OAUTH_ERROR.oauthFailed);
    assert.equal(
      publicOAuthErrorCode(new OAuthFlowError(OAUTH_ERROR.cancelled, 'secret')),
      OAUTH_ERROR.cancelled,
    );
  });
});

describe('oauth constants', () => {
  it('normalizes emails and rejects invalid values', () => {
    assert.equal(normalizeEmail('  Foo.Bar@Example.COM '), 'foo.bar@example.com');
    assert.equal(normalizeEmail('not-an-email'), null);
    assert.equal(normalizeEmail(''), null);
  });

  it('accepts known providers only', () => {
    assert.equal(isOAuthProvider('google'), true);
    assert.equal(isOAuthProvider('facebook'), true);
    assert.equal(isOAuthProvider('twitter'), false);
  });

  it('clips display names', () => {
    assert.equal(clipDisplayName('  Ada  ', 'x@y.z'), 'Ada');
    assert.equal(clipDisplayName('', 'x@y.z'), 'x@y.z');
    assert.equal(clipDisplayName('a'.repeat(300)).length, 255);
  });
});
