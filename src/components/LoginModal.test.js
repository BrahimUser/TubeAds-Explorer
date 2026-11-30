import { render, screen, fireEvent } from '@testing-library/react';
import LoginModal from './LoginModal';
import { startOAuthLogin } from '../services/oauthAuth';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key }),
}));

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({ refreshSession: jest.fn() }),
}));

jest.mock('../mutations/useAuth', () => ({
  useLogin: () => ({ mutateAsync: jest.fn(), isPending: false }),
  useRegister: () => ({ mutateAsync: jest.fn(), isPending: false }),
}));

jest.mock('../services/oauthAuth', () => ({
  __esModule: true,
  startOAuthLogin: jest.fn(),
}));

describe('LoginModal social login', () => {
  beforeEach(() => {
    startOAuthLogin.mockClear();
  });

  test('renders Google and Facebook continue buttons without breaking phone signup', () => {
    render(
      <LoginModal open authIntent="signin" onClose={() => {}} />,
    );

    expect(screen.getByRole('button', { name: 'authModal.continueWithGoogle' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'authModal.continueWithFacebook' })).toBeInTheDocument();
    expect(screen.getByLabelText('authModal.phoneLabel')).toBeInTheDocument();
    expect(screen.getByLabelText('authModal.passwordLabel')).toBeInTheDocument();
  });

  test('starts Google OAuth when the button is clicked', () => {
    render(
      <LoginModal open authIntent="signin" onClose={() => {}} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'authModal.continueWithGoogle' }));
    expect(startOAuthLogin).toHaveBeenCalledWith('google');
  });
});
