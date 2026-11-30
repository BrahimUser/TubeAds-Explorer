function decodeSegment(segment) {
  try {
    return decodeURIComponent(segment.replace(/\+/g, ' '));
  } catch {
    return segment.replace(/\+/g, ' ');
  }
}

export function isUrlLikeTitle(value) {
  if (!value || typeof value !== 'string') return false;
  const t = value.trim();
  return /^https?:\/\//i.test(t) || t.includes('avito.ma/') || t.includes('facebook.com/');
}

/**
 * Derive a human-readable title from marketplace listing URLs (Avito.ma slug, etc.).
 */
export function titleFromListingUrl(url) {
  if (!url) return '';
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    const parts = u.pathname.split('/').filter(Boolean);
    let slug = parts[parts.length - 1] || '';
    slug = slug.replace(/\.(htm|html|php)$/i, '');
    slug = slug.replace(/_\d{5,}$/, '');
    slug = slug.replace(/-/g, ' ');
    slug = slug.replace(/_/g, ' ');
    slug = decodeSegment(slug).replace(/\s+/g, ' ').trim();
    if (!slug) return '';
    if (host.includes('facebook.com') && u.pathname.includes('/marketplace/item/')) {
      if (/^\d+$/.test(slug)) return '';
    }
    if (host.includes('avito.ma')) {
      return slug.charAt(0).toUpperCase() + slug.slice(1);
    }
    return slug;
  } catch {
    return '';
  }
}

export function resolveListingTitle({ title, url }) {
  const trimmed = title?.trim() || '';
  const bareFbItemId =
    /^\d{10,}$/.test(trimmed) &&
    (() => {
      try {
        const u = new URL(url);
        return u.hostname.includes('facebook.com') && u.pathname.includes('/marketplace/item/');
      } catch {
        return false;
      }
    })();
  if (bareFbItemId) {
    const fromUrl = titleFromListingUrl(url);
    return fromUrl || 'Annonce externe';
  }
  if (trimmed && !isUrlLikeTitle(trimmed)) return trimmed;
  const fromUrl = titleFromListingUrl(url);
  if (fromUrl) return fromUrl;
  if (trimmed && !isUrlLikeTitle(trimmed)) return trimmed;
  return fromUrl || 'Annonce externe';
}
