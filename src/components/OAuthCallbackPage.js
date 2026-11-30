import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { completeOAuthLogin, parseOAuthCallbackSearch } from '../services/oauthAuth';

/**
 * Completes the OAuth redirect: exchanges the one-time code for JWTs, then hands off to App.
 */
export default function OAuthCallbackPage({ onSuccess, onGoHome }) {
  const { t } = useTranslation();
  const { refreshSession } = useAuth();
  const [status, setStatus] = useState('pending');
  const [errorKind, setErrorKind] = useState('oauth_failed');
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;

    const { error, code } = parseOAuthCallbackSearch(window.location.search);
    if (error === 'cancelled') {
      setStatus('cancelled');
      return;
    }
    if (error) {
      setErrorKind(error);
      setStatus('error');
      return;
    }
    if (!code) {
      setErrorKind('oauth_failed');
      setStatus('error');
      return;
    }

    completeOAuthLogin(code)
      .then(async () => {
        await refreshSession?.();
        onSuccess?.();
      })
      .catch(() => {
        setErrorKind('oauth_failed');
        setStatus('error');
      });
  }, [onSuccess, refreshSession]);

  const title =
    status === 'pending'
      ? t('oauthCallback.signingIn')
      : status === 'cancelled'
        ? t('oauthCallback.cancelled')
        : errorKind === 'not_configured'
          ? t('oauthCallback.notConfigured')
          : t('oauthCallback.failed');

  return (
    <main className="grid min-h-[70vh] place-items-center px-4 py-16">
      <div className="w-full max-w-[420px] rounded-3xl border border-orange-100/90 bg-white p-8 text-center shadow-2xl ring-1 ring-orange-50">
        <p className="text-xs font-bold uppercase tracking-wider text-brand-600">
          {t('oauthCallback.badge')}
        </p>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">{title}</h1>
        {status === 'pending' && (
          <p className="mt-3 text-sm text-slate-600">{t('oauthCallback.pleaseWait')}</p>
        )}
        {status !== 'pending' && (
          <div className="mt-6">
            <button
              type="button"
              onClick={() => onGoHome?.()}
              className="inline-flex min-h-[48px] items-center justify-center rounded-2xl bg-brand-500 px-6 text-sm font-bold text-white shadow-md transition hover:bg-brand-600"
            >
              {t('oauthCallback.goHome')}
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
