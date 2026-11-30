import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { CATEGORIES, categoryFirestoreValue, getSortedCities } from '../services/categories';
import { buildMoroccoE164 } from '../services/phonePasswordAuth';
import { fetchListingClaim, submitListingClaim } from '../services/listingClaim';
import { Icon } from './Icons';

function coercePriceCentsFromInput(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return 0;
  const n = Number.parseFloat(raw.replace(',', '.'));
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.round(n * 100));
}

function categoryIdFromStored(stored) {
  if (!stored) return '';
  const byId = CATEGORIES.find((c) => c.id === stored);
  if (byId) return byId.id;
  const byLabel = CATEGORIES.find((c) => c.label === stored);
  if (byLabel) return byLabel.id;
  return '';
}

/**
 * One-time seller claim page: edit listing fields + phone/password to take ownership.
 */
export default function ListingClaimPage({ token, onClaimed, onGoHome }) {
  const { t, i18n } = useTranslation();
  const { refreshSession } = useAuth();
  const sortedCities = useMemo(() => getSortedCities(t, i18n.language), [t, i18n.language]);

  const [status, setStatus] = useState('loading');
  const [loadError, setLoadError] = useState('');
  const [listing, setListing] = useState(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [category, setCategory] = useState('');
  const [city, setCity] = useState('');
  const [localPhone, setLocalPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    setLoadError('');
    fetchListingClaim(token)
      .then((data) => {
        if (cancelled) return;
        const ad = data.listing;
        setListing(ad);
        setTitle(ad.title || '');
        setDescription(ad.description || '');
        setPrice(typeof ad.priceCents === 'number' ? String(ad.priceCents / 100) : '');
        setCategory(categoryIdFromStored(ad.category));
        setCity(ad.city || '');
        setStatus('ready');
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(String(err?.message || err));
        setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitError('');

    const nextTitle = String(title ?? '').trim();
    if (!nextTitle) {
      setSubmitError(t('createAd.titleRequired'));
      return;
    }
    if (!buildMoroccoE164(localPhone)) {
      setSubmitError(t('authModal.errors.invalidPhone'));
      return;
    }
    if (!password || password.length < 6) {
      setSubmitError(t('authModal.errors.passwordTooShort'));
      return;
    }
    if (password !== confirmPassword) {
      setSubmitError(t('authModal.errors.passwordMismatch'));
      return;
    }

    setBusy(true);
    try {
      const result = await submitListingClaim(token, {
        phone: localPhone,
        password,
        title: nextTitle,
        description: String(description ?? '').trim(),
        priceCents: coercePriceCentsFromInput(price),
        category: category ? categoryFirestoreValue(category) : '',
        city: city || '',
        currency: listing?.currency || 'MAD',
      });
      await refreshSession?.();
      onClaimed?.(result.listing?.id || listing?.id);
    } catch (err) {
      setSubmitError(String(err?.message || err));
    } finally {
      setBusy(false);
    }
  }

  if (status === 'loading') {
    return (
      <main className="mx-auto max-w-lg px-4 py-16">
        <div className="flex items-center gap-3 text-sm font-semibold text-slate-700">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-brand-500" />
          {t('listingClaim.loading')}
        </div>
      </main>
    );
  }

  if (status === 'error') {
    return (
      <main className="mx-auto max-w-lg space-y-4 px-4 py-16 text-center">
        <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-red-50 text-red-600 ring-1 ring-red-100">
          <Icon name="close" className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-extrabold text-slate-900">{t('listingClaim.invalidTitle')}</h1>
        <p className="text-sm text-slate-600">{loadError || t('listingClaim.invalidBody')}</p>
        <button
          type="button"
          onClick={() => onGoHome?.()}
          className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-brand-500 px-5 text-sm font-bold text-white hover:bg-brand-600"
        >
          {t('listingClaim.goHome')}
        </button>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-lg px-4 py-10 sm:py-14">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <p className="text-xs font-bold uppercase tracking-wider text-brand-600">
          {t('listingClaim.badge')}
        </p>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">
          {t('listingClaim.title')}
        </h1>
        <p className="mt-2 text-sm text-slate-600">{t('listingClaim.subtitle')}</p>

        {listing?.thumbnailUrl ? (
          <img
            src={listing.thumbnailUrl}
            alt=""
            className="mt-5 h-40 w-full rounded-xl object-cover"
          />
        ) : null}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <label className="block">
            <div className="text-xs font-semibold text-slate-700">{t('createAd.fieldTitle')}</div>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={busy}
              required
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-300 focus:ring-2 focus:ring-brand-200 disabled:bg-slate-50"
            />
          </label>

          <label className="block">
            <div className="text-xs font-semibold text-slate-700">{t('createAd.fieldDescription')}</div>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
              disabled={busy}
              className="mt-1 w-full resize-y rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-300 focus:ring-2 focus:ring-brand-200 disabled:bg-slate-50"
            />
          </label>

          <label className="block">
            <div className="text-xs font-semibold text-slate-700">{t('createAd.fieldPrice')}</div>
            <input
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              disabled={busy}
              inputMode="decimal"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-300 focus:ring-2 focus:ring-brand-200 disabled:bg-slate-50"
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <div className="text-xs font-semibold text-slate-700">{t('createAd.fieldCategory')}</div>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                disabled={busy}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-300 focus:ring-2 focus:ring-brand-200 disabled:bg-slate-50"
              >
                <option value="">{t('createAd.fieldCategoryPlaceholder')}</option>
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <div className="text-xs font-semibold text-slate-700">{t('createAd.fieldCity')}</div>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                disabled={busy}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-300 focus:ring-2 focus:ring-brand-200 disabled:bg-slate-50"
              >
                <option value="">{t('createAd.fieldCityPlaceholder')}</option>
                {sortedCities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="border-t border-slate-100 pt-4">
            <h2 className="text-sm font-extrabold text-slate-900">{t('listingClaim.accountSection')}</h2>
            <p className="mt-1 text-xs text-slate-500">{t('listingClaim.accountHint')}</p>
          </div>

          <label className="block">
            <div className="text-xs font-semibold text-slate-700">{t('authModal.phoneLabel')}</div>
            <div className="mt-1 flex overflow-hidden rounded-xl border border-slate-200 focus-within:border-brand-300 focus-within:ring-2 focus-within:ring-brand-200">
              <span className="grid place-items-center bg-slate-50 px-3 text-sm font-semibold text-slate-600">
                +212
              </span>
              <input
                value={localPhone}
                onChange={(e) => setLocalPhone(e.target.value.replace(/\D/g, '').slice(0, 12))}
                disabled={busy}
                inputMode="tel"
                placeholder="612345678"
                className="w-full px-3 py-2 text-sm outline-none disabled:bg-slate-50"
              />
            </div>
            <p className="mt-1 text-[11px] text-slate-500">{t('authModal.phoneHint')}</p>
          </label>

          <label className="block">
            <div className="text-xs font-semibold text-slate-700">{t('authModal.passwordLabel')}</div>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={busy}
              autoComplete="new-password"
              placeholder={t('authModal.passwordPlaceholder')}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-300 focus:ring-2 focus:ring-brand-200 disabled:bg-slate-50"
            />
          </label>

          <label className="block">
            <div className="text-xs font-semibold text-slate-700">{t('authModal.confirmPasswordLabel')}</div>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              disabled={busy}
              autoComplete="new-password"
              placeholder={t('authModal.confirmPasswordPlaceholder')}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-300 focus:ring-2 focus:ring-brand-200 disabled:bg-slate-50"
            />
          </label>

          {submitError ? (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {submitError}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={busy}
            className="inline-flex w-full min-h-[48px] items-center justify-center gap-2 rounded-xl bg-brand-500 px-4 text-sm font-extrabold text-white shadow-sm transition hover:bg-brand-600 disabled:opacity-60"
          >
            {busy ? t('listingClaim.submitting') : t('listingClaim.submit')}
          </button>
        </form>
      </div>
    </main>
  );
}
