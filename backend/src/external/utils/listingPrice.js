function decodeHtmlEntities(value) {
  if (!value) return value;
  return String(value)
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&amp;/g, '&');
}

function amountToMadCents(raw) {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  const mad = Number(digits);
  if (!Number.isFinite(mad) || mad <= 0) return null;
  return { priceCents: mad * 100, currency: 'MAD' };
}

/**
 * Parse Moroccan MAD amounts from Marketplace / classified text.
 * Supports:
 * - "7 000 DH" / "7000 MAD"
 * - Facebook UI "MAD7,000" / "MAD7,000MAD7,500"
 * - Mobile OG Arabic dirham "د.م.78000" / "د.م. 7 000"
 */
export function parseMadPriceFromText(text) {
  if (!text || typeof text !== 'string') return null;
  const normalized = decodeHtmlEntities(text);

  // Arabic dirham abbreviation used in Facebook mobile OG descriptions
  const arabicMad = normalized.match(/د\.?\s*م\.?\s*(\d{1,3}(?:[\s.,\u202f\u00a0]\d{3})+|\d{3,})/);
  if (arabicMad) {
    const parsed = amountToMadCents(arabicMad[1]);
    if (parsed) return parsed;
  }

  // Facebook Marketplace UI: MAD7,000 or MAD 7,000 (currency first)
  const fbPrefix = normalized.match(
    /(?:^|[^\w])MAD\s*(\d{1,3}(?:[,\s\u202f\u00a0]\d{3})+|\d+)/i,
  );
  if (fbPrefix) {
    const parsed = amountToMadCents(fbPrefix[1]);
    if (parsed) return parsed;
  }

  // Classic classifieds: 7 000 DH / 7000 MAD / 7.500 Dhs
  const suffix = normalized.match(
    /(\d{1,3}(?:[\s.,\u202f\u00a0]\d{3})+|\d+)\s*(?:DH|MAD|Dhs)\b/i,
  );
  if (suffix) {
    const parsed = amountToMadCents(suffix[1]);
    if (parsed) return parsed;
  }

  return null;
}

/** Pull "in City, Region." from Facebook mobile OG descriptions. */
export function parseFacebookLocationFromText(text) {
  if (!text || typeof text !== 'string') return '';
  const normalized = decodeHtmlEntities(text).replace(/\s+/g, ' ').trim();
  const m = normalized.match(/\bin\s+([^.]{2,120})\.?$/i);
  if (!m) return '';
  return m[1].replace(/\s*-\s*$/, '').trim();
}

export function resolveExternalListingPrice(row) {
  if (!row) return { priceCents: null, currency: 'MAD' };
  const stored = row.priceCents != null ? Number(row.priceCents) : null;
  if (stored != null && !Number.isNaN(stored) && stored > 0) {
    return { priceCents: stored, currency: row.currency || 'MAD' };
  }

  const pm = row.rawMetadata?.pageMetadata;
  if (pm?.priceCents != null && pm.priceCents > 0) {
    return { priceCents: pm.priceCents, currency: pm.currency || row.currency || 'MAD' };
  }

  const ogTitle = decodeHtmlEntities(row.rawMetadata?.openGraph?.title || '');
  const fromOg = parseMadPriceFromText(ogTitle);
  if (fromOg) return fromOg;

  const fromPageTitle = parseMadPriceFromText(pm?.title || '');
  if (fromPageTitle) return fromPageTitle;

  const fromDesc = parseMadPriceFromText(row.description || pm?.description || '');
  if (fromDesc) return fromDesc;

  // Sometimes price is only in rawMetadata blobs copied from the UI
  const fromRaw = parseMadPriceFromText(JSON.stringify(row.rawMetadata || {}));
  if (fromRaw) return fromRaw;

  return { priceCents: null, currency: row.currency || 'MAD' };
}
