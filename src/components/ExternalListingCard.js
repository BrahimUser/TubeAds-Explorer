/**
 * External marketplace listing card — aligned with AdCard; opens on-site PDP + original link on PDP.
 */
import { useTranslation } from 'react-i18next';
import { cityLabel, categoryLabel } from '../services/categories';
import { formatListingPrice, hasListingPrice } from '../utils/formatListingPrice';
import { displayExternalTitle, effectiveExternalPriceCents } from '../services/externalListingsDisplay';
import { Icon } from './Icons';

export default function ExternalListingCard({ listing, onOpenDetail }) {
  const { t, i18n } = useTranslation();
  if (!listing) return null;

  const lang = i18n.language;
  const thumb = listing.thumbnailUrl || listing.imageUrls?.[0] || '';
  const location =
    listing.location?.trim() ||
    (listing.city ? cityLabel(listing.city) : '') ||
    categoryLabel(listing.categoryId);

  const openDetail = () => onOpenDetail?.(listing);

  const priceCents = effectiveExternalPriceCents(listing);
  const priceLabel = hasListingPrice(priceCents)
    ? formatListingPrice(priceCents, listing.currency, lang)
    : t('externalListing.priceOnSite');

  return (
    <article className="group relative overflow-hidden rounded-xl border border-slate-200/70 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.045)] ring-1 ring-violet-100/80 transition hover:z-[1] hover:border-violet-200 hover:shadow-[0_8px_28px_rgba(15,23,42,0.06)]">
      <button
        type="button"
        className="relative block w-full overflow-hidden rounded-t-xl text-start outline-none ring-inset focus-visible:ring-2 focus-visible:ring-brand-400"
        onClick={openDetail}
      >
        <div className="relative aspect-[4/3] w-full bg-slate-50">
          {thumb ? (
            <img
              src={thumb}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-sm text-slate-400">
              {t('card.noPreview')}
            </div>
          )}
          <span className="absolute start-2.5 top-2.5 rounded-md bg-violet-600 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white shadow">
            {t('externalListing.badgeShort', { defaultValue: 'External' })}
          </span>
        </div>
      </button>

      <div className="space-y-2 p-4">
        <div
          role={onOpenDetail ? 'button' : undefined}
          tabIndex={onOpenDetail ? 0 : undefined}
          onClick={onOpenDetail ? openDetail : undefined}
          onKeyDown={
            onOpenDetail
              ? (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openDetail();
                  }
                }
              : undefined
          }
          className={
            onOpenDetail
              ? '-m-1 cursor-pointer space-y-2 rounded-xl p-1 text-start outline-none transition hover:bg-slate-50/90 focus-visible:ring-2 focus-visible:ring-brand-400'
              : 'space-y-2'
          }
        >
          <p className="text-[10px] font-bold uppercase tracking-wide text-violet-600">
            {listing.sourceName || listing.sourceId}
          </p>
          <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug text-slate-900">
            {displayExternalTitle(listing) || t('card.untitled')}
          </h3>
          <div
            className={
              hasListingPrice(priceCents)
                ? 'text-lg font-extrabold text-brand-500'
                : 'text-sm font-bold text-slate-600'
            }
          >
            {priceLabel}
          </div>
          <div className="flex flex-wrap items-center gap-x-1 text-xs font-medium text-slate-500">
            {location ? (
              <>
                <Icon name="pin" className="h-3.5 w-3.5 shrink-0 opacity-75" />
                <span>{location}</span>
              </>
            ) : null}
          </div>
        </div>
        {onOpenDetail && (
          <button
            type="button"
            className="mt-1 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200/90 bg-white py-2.5 text-center text-xs font-bold text-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:border-slate-300 hover:bg-slate-50"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              openDetail();
            }}
          >
            <Icon name="search" className="h-3.5 w-3.5 shrink-0 text-brand-600" />
            {t('card.viewListing')}
          </button>
        )}
      </div>
    </article>
  );
}
