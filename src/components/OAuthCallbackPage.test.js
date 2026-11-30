import { render, screen, waitFor } from '@testing-library/react';
import OAuthCallbackPage from './OAuthCallbackPage';

const mockRefreshSession = jest.fn(async () => {});
const mockCompleteOAuthLogin = jest.fn();

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key }),
}));

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({ refreshSession: mockRefreshSession }),
}));

jest.mock('../services/oauthAuth', () => {
  const actual = jest.requireActual('../services/oauthAuth');
  return {
    ...actual,
    completeOAuthLogin: (...args) => mockCompleteOAuthLogin(...args),
  };
});

describe('OAuthCallbackPage', () => {
  afterEach(() => {
    window.history.replaceState({}, '', '/');
    mockCompleteOAuthLogin.mockReset();
    mockRefreshSession.mockClear();
  });

  test('shows a cancelled message when the provider denies access', async () => {
    window.history.replaceState({}, '', '/oauth/callback?error=cancelled');
    render(<OAuthCallbackPage onSuccess={jest.fn()} onGoHome={jest.fn()} />);
    expect(await screen.findByText('oauthCallback.cancelled')).toBeInTheDocument();
    expect(mockCompleteOAuthLogin).not.toHaveBeenCalled();
  });

  test('exchanges a one-time code and calls onSuccess', async () => {
    window.history.replaceState({}, '', '/oauth/callback?code=one-time');
    mockCompleteOAuthLogin.mockResolvedValue({ uid: 'u1' });
    const onSuccess = jest.fn();
    render(<OAuthCallbackPage onSuccess={onSuccess} onGoHome={jest.fn()} />);
    await waitFor(() => expect(mockCompleteOAuthLogin).toHaveBeenCalledWith('one-time'));
    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
  });
});
