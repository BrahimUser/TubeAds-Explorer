import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildGoogleAuthUrl } from './providers/google.js';
import { buildFacebookAuthUrl } from './providers/facebook.js';

describe('OAuth authorization URLs', () => {
  it('builds a Google authorize URL with the callback and state', () => {
    const url = new URL(buildGoogleAuthUrl({
      clientId: 'google-client',
      redirectUri: 'http://localhost:3002/api/auth/oauth/google/callback',
      state: 'signed-state',
    }));
    assert.equal(url.origin, 'https://accounts.google.com');
    assert.equal(url.searchParams.get('client_id'), 'google-client');
    assert.equal(url.searchParams.get('redirect_uri'), 'http://localhost:3002/api/auth/oauth/google/callback');
    assert.equal(url.searchParams.get('state'), 'signed-state');
    assert.equal(url.searchParams.get('response_type'), 'code');
    assert.match(url.searchParams.get('scope'), /email/);
  });

  it('builds a Facebook authorize URL with the callback and state', () => {
    const url = new URL(buildFacebookAuthUrl({
      appId: 'fb-app',
      redirectUri: 'http://localhost:3002/api/auth/oauth/facebook/callback',
      state: 'signed-state',
    }));
    assert.equal(url.hostname, 'www.facebook.com');
    assert.equal(url.searchParams.get('client_id'), 'fb-app');
    assert.equal(url.searchParams.get('redirect_uri'), 'http://localhost:3002/api/auth/oauth/facebook/callback');
    assert.equal(url.searchParams.get('state'), 'signed-state');
    assert.equal(url.searchParams.get('scope'), 'public_profile');
    assert.doesNotMatch(url.searchParams.get('scope'), /email/);
  });
});
