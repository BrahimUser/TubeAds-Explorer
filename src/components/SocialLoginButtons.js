function GoogleMark({ className = 'h-5 w-5' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.6h5.1c-.2 1.2-.8 2.2-1.7 2.9l2.8 2.2c1.6-1.5 2.6-3.7 2.6-6.4 0-.6-.1-1.2-.2-1.8H12z"
      />
      <path
        fill="#34A853"
        d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6L2.3 7.4A12 12 0 0 0 1.2 12c0 1.6.4 3.2 1.1 4.6l3-2.3z"
      />
      <path
        fill="#4A90E2"
        d="M12 4.8c1.7 0 3.2.6 4.4 1.7l2.5-2.5A12 12 0 0 0 5.3 7.4l3 2.3C9.1 7.4 10.4 4.8 12 4.8z"
      />
      <path
        fill="#FBBC05"
        d="M12 19.2c-1.6 0-3-.5-4-1.5l-3 2.3A12 12 0 0 0 12 23.2c3.2 0 5.9-1.1 7.8-2.9l-2.8-2.2c-.8.6-2 1.1-3 1.1z"
      />
    </svg>
  );
}

function FacebookMark({ className = 'h-5 w-5' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#1877F2"
        d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.03 1.8-4.7 4.54-4.7 1.31 0 2.68.24 2.68.24v2.97h-1.5c-1.49 0-1.95.93-1.95 1.88v2.26h3.32l-.53 3.49h-2.79V24C19.61 23.1 24 18.1 24 12.07z"
      />
    </svg>
  );
}

const BUTTON_CLASS =
  'flex w-full min-h-[48px] items-center justify-center gap-3 rounded-2xl border-2 border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 active:scale-[0.99] disabled:opacity-60';

/**
 * @param {object} props
 * @param {{ google?: boolean, facebook?: boolean }} [props.providers]
 * @param {boolean} [props.disabled]
 * @param {(provider: 'google' | 'facebook') => void} props.onStart
 * @param {(key: string) => string} props.t
 */
export default function SocialLoginButtons({
  providers = { google: true, facebook: true },
  disabled = false,
  onStart,
  t,
}) {
  const showGoogle = providers.google !== false;
  const showFacebook = providers.facebook !== false;
  if (!showGoogle && !showFacebook) return null;

  return (
    <div className="space-y-3">
      {showGoogle && (
        <button
          type="button"
          disabled={disabled}
          onClick={() => onStart('google')}
          className={BUTTON_CLASS}
        >
          <GoogleMark />
          {t('authModal.continueWithGoogle')}
        </button>
      )}
      {showFacebook && (
        <button
          type="button"
          disabled={disabled}
          onClick={() => onStart('facebook')}
          className={BUTTON_CLASS}
        >
          <FacebookMark />
          {t('authModal.continueWithFacebook')}
        </button>
      )}
      <div className="flex items-center gap-3 pt-1">
        <span className="h-px flex-1 bg-slate-200" />
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          {t('authModal.orDivider')}
        </span>
        <span className="h-px flex-1 bg-slate-200" />
      </div>
    </div>
  );
}
