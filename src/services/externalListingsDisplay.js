export function titleFromListingUrl(url) {
  if (!url) return '';
  try {
    const u = new URL(url);
    let slug = u.pathname.split('/').filter(Boolean).pop() || '';
    slug = slug.replace(/\.(htm|html|php)$/i, '');
    slug = slug.replace(/_\d{5,}$/, '');
    slug = decodeURIComponent(slug.replace(/_/g, ' ').replace(/-/g, ' ')).trim();
    if (!slug) return '';
    return slug.charAt(0).toUpperCase() + slug.slice(1);
  } catch {
    return '';
  }
}

export function isUrlLikeTitle(value) {
  if (!value || typeof value !== 'string') return false;
  const t = value.trim();
  return /^https?:\/\//i.test(t) || t.includes('avito.ma/');
}

export function displayExternalTitle(listing) {
  if (!listing) return '';
  const t = listing.title?.trim();
  const url = listing.originalUrl || '';
  const bareFbId =
    /^\d{10,}$/.test(t || '') &&
    url.includes('facebook.com') &&
    url.includes('/marketplace/item/');
  if (bareFbId) {
    return titleFromListingUrl(url) || t || '';
  }
  if (t && !isUrlLikeTitle(t)) return t;
  return titleFromListingUrl(listing.originalUrl) || t || '';
}

export function effectiveExternalPriceCents(listing) {
  if (!listing) return null;
  const n = Number(listing.priceCents);
  if (Number.isFinite(n) && n > 0) return n;
  return null;
}
