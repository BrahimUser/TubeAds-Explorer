import {
  completeOAuthLogin,
  getOAuthStartUrl,
  mapOAuthCallbackError,
  parseOAuthCallbackSearch,
} from './oauthAuth';

jest.mock('../api/client', () => {
  const setTokens = jest.fn();
  return {
    __esModule: true,
    default: {
      get: jest.fn(),
      post: jest.fn(),
    },
    setTokens,
    unwrap: (res) => res.data?.data ?? res.data,
  };
});

const { default: api, setTokens } = require('../api/client');

describe('oauthAuth', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('builds OAuth start URLs', () => {
    expect(getOAuthStartUrl('google')).toMatch(/\/auth\/oauth\/google$/);
    expect(getOAuthStartUrl('facebook')).toMatch(/\/auth\/oauth\/facebook$/);
  });

  test('maps cancelled provider errors', () => {
    expect(mapOAuthCallbackError('access_denied')).toBe('cancelled');
    expect(mapOAuthCallbackError('cancelled')).toBe('cancelled');
  });

  test('parses callback search params', () => {
    expect(parseOAuthCallbackSearch('?error=access_denied')).toEqual({
      error: 'cancelled',
      code: '',
    });
    expect(parseOAuthCallbackSearch('?code=abc123')).toEqual({
      error: null,
      code: 'abc123',
    });
  });

  test('completeOAuthLogin stores tokens', async () => {
    api.post.mockResolvedValue({
      data: {
        data: {
          accessToken: 'a',
          refreshToken: 'r',
          user: { id: 'u1', email: 'a@b.c', displayName: 'Ada' },
        },
      },
    });
    const user = await completeOAuthLogin('the-code');
    expect(api.post).toHaveBeenCalledWith('/auth/oauth/complete', { code: 'the-code' });
    expect(setTokens).toHaveBeenCalledWith({ accessToken: 'a', refreshToken: 'r' });
    expect(user).toMatchObject({ uid: 'u1', email: 'a@b.c' });
  });
});
