import { APP_NAME } from './constants/branding';
import { OAUTH_CALLBACK_PATH, isOAuthCallbackPath } from './utils/routing';

test('branding is configured', () => {
  expect(APP_NAME).toEqual(expect.any(String));
  expect(APP_NAME.length).toBeGreaterThan(0);
});

test('oauth callback path is recognized', () => {
  expect(isOAuthCallbackPath(OAUTH_CALLBACK_PATH)).toBe(true);
  expect(isOAuthCallbackPath('/')).toBe(false);
});
