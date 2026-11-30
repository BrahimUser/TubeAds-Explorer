import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolveOAuthUserAction, shouldUpdateDisplayName } from './resolveOAuthUserAction.js';

describe('resolveOAuthUserAction', () => {
  it('logs in when the provider account already exists', () => {
    const user = { id: 'u1', email: 'a@b.c' };
    const action = resolveOAuthUserAction({
      account: { user },
      userByEmail: { id: 'other' },
    });
    assert.deepEqual(action, { type: 'login', user });
  });

  it('links when the email already belongs to a user', () => {
    const userByEmail = { id: 'u2', email: 'a@b.c' };
    const action = resolveOAuthUserAction({ account: null, userByEmail });
    assert.deepEqual(action, { type: 'link', user: userByEmail });
  });

  it('creates a user when there is no account or email match', () => {
    assert.deepEqual(resolveOAuthUserAction({ account: null, userByEmail: null }), { type: 'create' });
  });
});

describe('shouldUpdateDisplayName', () => {
  it('fills an empty display name from the provider', () => {
    assert.equal(shouldUpdateDisplayName({ displayName: '' }, 'Ada'), true);
  });

  it('replaces a display name that is just the phone number', () => {
    assert.equal(
      shouldUpdateDisplayName({ displayName: '+212612345678', phoneNumber: '+212612345678' }, 'Ada'),
      true,
    );
  });

  it('does not overwrite a chosen display name', () => {
    assert.equal(shouldUpdateDisplayName({ displayName: 'Shop', phoneNumber: '+212612345678' }, 'Ada'), false);
  });
});
