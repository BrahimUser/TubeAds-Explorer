/**
 * External listing PDP — mirrors internal ProductDetailPage layout; no chat/checkout.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { categoryLabel } from '../services/categories';
import { useExternalListingDetail } from '../queries/useExternalListings';
import { SITE_GUTTER_CLASS, SITE_MAX_WIDTH_CLASS } from '../constants/layout';
import { formatListingPrice, hasListingPrice } from '../utils/formatListingPrice';
import { displayExternalTitle, effectiveExternalPriceCents } from '../services/externalListingsDisplay';
import { Icon } from './Icons';

function tsMs(ts) {
  if (!ts) return null;
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  if (typeof ts.seconds === 'number') return ts.seconds * 1000;
  if (ts instanceof Date) return ts.getTime();
  if (typeof ts === 'string') return new Date(ts).getTime();
  return null;
}

function relativeTime(ts, t) {
  const ms = tsMs(ts);
  if (ms == null) return '';
  const minutes = Math.round((Date.now() - ms) / 60000);
  if (minutes < 1) return t('product.timeJustNow');
  if (minutes < 60) return t('product.timeMinutesAgo', { minutes });
  const h = Math.round(minutes / 60);
  if (h < 24) return t('product.timeHoursAgo', { hours: h });
  const d = Math.round(h / 24);
  if (d < 14) return t('product.timeDaysAgo', { days: d });
  return t('product.timeWeeksAgo', { weeks: Math.round(d / 7) });
}

export default function ExternalProductDetailPage({ listingId, onBack }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { data: listing, isLoading, isError, error } = useExternalListingDetail(listingId);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    setActiveIndex(0);
  }, [listingId]);

  const images = useMemo(() => {
    if (!listing) return [];
    const fromGallery = Array.isArray(listing.imageUrls) ? listing.imageUrls.filter(Boolean) : [];
    const unique = [...new Set(fromGallery)];
    if (unique.length > 0) return unique;
    if (listing.thumbnailUrl) return [listing.thumbnailUrl];
    return [];
  }, [listing]);

  const canNavigateMedia = images.length > 1;

  const goPrev = useCallback(() => {
    setActiveIndex((i) => (images.length ? (i - 1 + images.length) % images.length : 0));
  }, [images.length]);

  const goNext = useCallback(() => {
    setActiveIndex((i) => (images.length ? (i + 1) % images.length : 0));
  }, [images.length]);

  useEffect(() => {
    if (!canNavigateMedia) return undefined;
    function onKey(e) {
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      }
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [canNavigateMedia, goPrev, goNext]);

  const status = isLoading ? 'loading' : isError ? 'error' : listing ? 'ready' : 'missing';
  const activeUrl = images[activeIndex];

  if (status === 'loading') {
    return (
      <main className={`min-h-screen bg-white pb-16 pt-6 ${SITE_GUTTER_CLASS}`}>
        <div className={`mx-auto ${SITE_MAX_WIDTH_CLASS} py-24 text-center text-slate-500`}>
          {t('product.loadingListing')}
        </div>
      </main>
    );
  }

  if (status === 'error') {
    return (
      <main className={`min-h-screen bg-white pb-16 pt-6 ${SITE_GUTTER_CLASS}`}>
        <div className={`mx-auto ${SITE_MAX_WIDTH_CLASS} max-w-lg py-16 text-center`}>
          <p className="text-slate-700">{t('product.cannotLoadListing')}</p>
          <p className="mt-2 text-sm text-slate-500">{String(error?.message || error)}</p>
          <button
            type="button"
            onClick={onBack}
            className="mt-6 rounded-xl bg-brand-500 px-5 py-2.5 text-sm font-bold text-white shadow hover:bg-brand-600"
          >
            {t('common.back')}
          </button>
        </div>
      </main>
    );
  }

  if (status === 'missing' || !listing) {
    return (
      <main className={`min-h-screen bg-white pb-16 pt-6 ${SITE_GUTTER_CLASS}`}>
        <div className={`mx-auto ${SITE_MAX_WIDTH_CLASS} py-16 text-center text-slate-600`}>
          <p className="font-semibold text-slate-900">{t('product.listingNotFound')}</p>
          <button
            type="button"
            onClick={onBack}
            className="mt-6 text-sm font-bold text-brand-600 hover:text-brand-700"
          >
            {t('product.backToMarketplace')}
          </button>
        </div>
      </main>
    );
  }

  const priceCents = effectiveExternalPriceCents(listing);
  const priceLabel = hasListingPrice(priceCents)
    ? formatListingPrice(priceCents, listing.currency, lang)
    : t('externalListing.priceOnSite');

  return (
    <main className="min-h-screen bg-white pb-20 pt-4 sm:pt-6">
      <div className={`mx-auto ${SITE_MAX_WIDTH_CLASS} ${SITE_GUTTER_CLASS}`}>
        <nav className="mb-6 flex flex-wrap items-center gap-1 text-sm text-slate-500">
          <button type="button" onClick={onBack} className="font-medium text-brand-600 hover:text-brand-700">
            {t('common.home')}
          </button>
          <span aria-hidden className="text-slate-300">
            /
          </span>
          <span className="text-slate-700">{categoryLabel(listing.categoryId) || t('product.ad')}</span>
          <span aria-hidden className="text-slate-300">
            /
          </span>
          <span className="line-clamp-1 max-w-[min(100%,28rem)] font-medium text-slate-900">
            {displayExternalTitle(listing) || t('common.untitled')}
          </span>
        </nav>

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-10 xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="min-w-0 space-y-5">
            <div className="relative overflow-hidden rounded-2xl border border-violet-200/60 bg-slate-50 shadow-sm">
              {activeUrl ? (
                <img
                  src={activeUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="aspect-[4/3] w-full object-contain sm:aspect-[16/10]"
                />
              ) : (
                <div className="flex aspect-[4/3] w-full items-center justify-center text-slate-400 sm:aspect-[16/10]">
                  {t('common.noImage')}
                </div>
              )}
              {canNavigateMedia && (
                <>
                  <button
                    type="button"
                    aria-label={t('product.previousImage')}
                    onClick={goPrev}
                    className="absolute start-2 top-1/2 z-10 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-slate-200/90 bg-white/95 text-slate-700 shadow-md transition hover:bg-white"
                  >
                    <Icon name="chevronDown" className="h-5 w-5 rotate-90 rtl:-rotate-90" />
                  </button>
                  <button
                    type="button"
                    aria-label={t('product.nextImage')}
                    onClick={goNext}
                    className="absolute end-2 top-1/2 z-10 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-slate-200/90 bg-white/95 text-slate-700 shadow-md transition hover:bg-white"
                  >
                    <Icon name="chevronDown" className="h-5 w-5 -rotate-90 rtl:rotate-90" />
                  </button>
                </>
              )}
              {images.length > 0 && (
                <span className="absolute bottom-3 end-3 z-10 rounded-md bg-slate-900/75 px-2 py-1 text-xs font-semibold text-white">
                  {activeIndex + 1}/{images.length}
                </span>
              )}
              <span className="absolute start-3 top-3 z-10 rounded-md bg-violet-600 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white shadow">
                {t('externalListing.badge')}
              </span>
            </div>

            {canNavigateMedia && (
              <div className="flex gap-2 overflow-x-auto pb-1 pt-2 pl-2">
                {images.map((url, i) => (
                  <button
                    key={`${url}-${i}`}
                    type="button"
                    onClick={() => setActiveIndex(i)}
                    className={
                      'relative h-16 w-20 shrink-0 overflow-hidden rounded-lg ring-2 ring-offset-2 transition ' +
                      (i === activeIndex ? 'ring-brand-500' : 'ring-transparent hover:ring-slate-200')
                    }
                  >
                    <img src={url} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}

            {listing.description?.trim() && (
              <section>
                <h2 className="text-lg font-extrabold tracking-tight text-slate-900">{t('product.description')}</h2>
                <div className="mt-3 whitespace-pre-wrap rounded-xl border border-slate-100 bg-slate-50/60 px-4 py-3 text-sm leading-relaxed text-slate-700">
                  {listing.description.trim()}
                </div>
              </section>
            )}
          </div>

          <aside className="min-w-0 space-y-5 lg:sticky lg:top-24 lg:self-start">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_14px_rgba(15,23,42,0.06)]">
              <p className="text-[11px] font-bold uppercase tracking-wide text-violet-600">
                {t('externalListing.source', { source: listing.sourceName || listing.sourceId })}
              </p>
              <h1 className="mt-2 text-xl font-extrabold leading-snug tracking-tight text-slate-900 sm:text-2xl">
                {displayExternalTitle(listing) || t('common.untitled')}
              </h1>
              <p className="mt-3 text-2xl font-extrabold text-brand-500 sm:text-3xl">{priceLabel}</p>
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-500">
                {listing.location ? (
                  <span className="inline-flex items-center gap-1">
                    <Icon name="pin" className="h-3.5 w-3.5 opacity-70" />
                    {listing.location}
                  </span>
                ) : null}
                {listing.collectedAt ? (
                  <>
                    {listing.location ? <span className="text-slate-300">•</span> : null}
                    <span>{relativeTime(listing.collectedAt, t) || t('common.recent')}</span>
                  </>
                ) : null}
              </div>

              <p className="mt-4 rounded-xl border border-violet-100 bg-violet-50/80 px-3 py-2.5 text-xs leading-relaxed text-violet-900">
                {t('externalListing.disclaimer')}
              </p>

              <a
                href={listing.originalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-3 text-sm font-extrabold text-white shadow transition hover:bg-violet-700"
              >
                {t('externalListing.viewOriginal')}
                <span aria-hidden="true">↗</span>
              </a>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}
