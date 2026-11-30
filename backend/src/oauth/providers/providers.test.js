import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fetchGoogleProfile } from './google.js';
import { fetchFacebookProfile } from './facebook.js';
import { OAUTH_ERROR } from '../oauthConstants.js';

function jsonResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    json: async () => body,
  };
}

describe('fetchGoogleProfile', () => {
  it('returns a normalized profile after exchanging the code', async () => {
    const fetchImpl = async (url, options) => {
      if (String(url).includes('/token')) {
        assert.equal(options.method, 'POST');
        return jsonResponse(200, { access_token: 'g-token' });
      }
      return jsonResponse(200, {
        sub: 'google-123',
        email: 'Ada@Example.com',
        email_verified: true,
        name: 'Ada Lovelace',
      });
    };
    const profile = await fetchGoogleProfile({
      clientId: 'id',
      clientSecret: 'secret',
      redirectUri: 'http://localhost/callback',
      code: 'code',
      fetchImpl,
    });
    assert.deepEqual(profile, {
      provider: 'google',
      providerAccountId: 'google-123',
      email: 'ada@example.com',
      displayName: 'Ada Lovelace',
    });
  });

  it('throws oauth_failed when Google rejects the code', async () => {
    const fetchImpl = async () => jsonResponse(400, { error: 'invalid_grant' });
    await assert.rejects(
      () => fetchGoogleProfile({
        clientId: 'id',
        clientSecret: 'secret',
        redirectUri: 'http://localhost/callback',
        code: 'bad',
        fetchImpl,
      }),
      (err) => err.oauthErrorCode === OAUTH_ERROR.oauthFailed,
    );
  });
});

describe('fetchFacebookProfile', () => {
  it('returns a normalized profile after exchanging the code', async () => {
    const fetchImpl = async (url) => {
      const href = String(url);
      if (href.includes('/oauth/access_token')) {
        return jsonResponse(200, { access_token: 'fb-token' });
      }
      return jsonResponse(200, { id: 'fb-99', name: 'Ada', email: 'ada@example.com' });
    };
    const profile = await fetchFacebookProfile({
      appId: 'id',
      appSecret: 'secret',
      redirectUri: 'http://localhost/callback',
      code: 'code',
      fetchImpl,
    });
    assert.equal(profile.provider, 'facebook');
    assert.equal(profile.providerAccountId, 'fb-99');
    assert.equal(profile.email, 'ada@example.com');
  });

  it('still logs in when Facebook does not return an email', async () => {
    const fetchImpl = async (url) => {
      const href = String(url);
      if (href.includes('/oauth/access_token')) {
        return jsonResponse(200, { access_token: 'fb-token' });
      }
      return jsonResponse(200, { id: 'fb-99', name: 'Ada' });
    };
    const profile = await fetchFacebookProfile({
      appId: 'id',
      appSecret: 'secret',
      redirectUri: 'http://localhost/callback',
      code: 'code',
      fetchImpl,
    });
    assert.equal(profile.providerAccountId, 'fb-99');
    assert.equal(profile.email, null);
    assert.equal(profile.displayName, 'Ada');
  });
});
