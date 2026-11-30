import { DEFAULT_LANGUAGE } from '../i18n';

const CURRENCY_SUFFIX = { MAD: 'MAD', EUR: '€', USD: '$' };
const NUMBER_LOCALE_FOR_LANG = { fr: 'fr-FR', en: 'en-US', ar: 'ar-MA' };

/** Format listing price like AdCard / PDP (shows em dash when unknown). */
export function formatListingPrice(priceCents, currency = 'MAD', lang = DEFAULT_LANGUAGE) {
  if (priceCents == null || typeof priceCents !== 'number' || Number.isNaN(priceCents)) {
    return '—';
  }
  const amount = priceCents / 100;
  const grouped = Math.round(amount).toLocaleString(NUMBER_LOCALE_FOR_LANG[lang] || 'en-US');
  const suffix = CURRENCY_SUFFIX[currency] || currency;
  return currency === 'MAD' ? `${grouped} ${suffix}` : `${suffix}${grouped}`;
}

export function hasListingPrice(priceCents) {
  return typeof priceCents === 'number' && !Number.isNaN(priceCents);
}
