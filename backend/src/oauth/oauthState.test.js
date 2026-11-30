import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createOAuthState, verifyOAuthState } from './oauthState.js';

const SECRET = 'test-oauth-state-secret-min-32-chars';

describe('oauthState', () => {
  it('round-trips a signed state for the same provider', () => {
    const state = createOAuthState(SECRET, { provider: 'google' });
    const payload = verifyOAuthState(SECRET, state, 'google');
    assert.equal(payload.provider, 'google');
    assert.equal(payload.typ, 'oauth_state');
    assert.ok(payload.nonce);
  });

  it('rejects a state meant for another provider', () => {
    const state = createOAuthState(SECRET, { provider: 'google' });
    assert.equal(verifyOAuthState(SECRET, state, 'facebook'), null);
  });

  it('rejects tampered or empty state', () => {
    assert.equal(verifyOAuthState(SECRET, '', 'google'), null);
    assert.equal(verifyOAuthState(SECRET, 'not-a-jwt', 'google'), null);
    const state = createOAuthState(SECRET, { provider: 'google' });
    assert.equal(verifyOAuthState('other-secret', state, 'google'), null);
  });
});
