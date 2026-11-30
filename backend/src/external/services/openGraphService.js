import { resolveListingTitle } from '../utils/listingTitle.js';
import {
  parseMadPriceFromText,
  parseFacebookLocationFromText,
} from '../utils/listingPrice.js';
import {
  fetchFacebookMarketplaceGallery,
  facebookImageDedupeKey,
} from './facebookGalleryService.js';

function decodeMetaContent(value) {
  if (!value) return value;
  return String(value)
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function userAgentForMetadataFetch(url) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (host.includes('facebook.com')) {
      // Mobile Safari OG includes price as "د.م.78000" + location under the title.
      // facebookexternalhit often omits price entirely.
      return 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
    }
  } catch {
    /* ignore */
  }
  return 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';
}

const FACEBOOK_CRAWLER_UA =
  'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)';
const FACEBOOK_MOBILE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

function pickMetaContent(html, prop) {
  const re1 = new RegExp(
    `<meta[^>]+property=["']${prop}["'][^>]+content=["']([^"']+)["']`,
    'i',
  );
  const m1 = html.match(re1);
  if (m1) return decodeMetaContent(m1[1]);
  const re2 = new RegExp(
    `<meta[^>]+content=["']([^"']+)["'][^>]+property=["']${prop}["']`,
    'i',
  );
  return decodeMetaContent(re2.exec(html)?.[1] ?? null);
}

function pickAllMetaImages(html) {
  const urls = [];
  const seen = new Set();
  const add = (raw) => {
    if (!raw || seen.has(raw)) return;
    const url = decodeMetaContent(raw).trim();
    if (!url.startsWith('http')) return;
    seen.add(raw);
    urls.push(url);
  };
  const patterns = [
    /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/gi,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/gi,
    /<meta[^>]+property=["']og:image:url["'][^>]+content=["']([^"']+)["']/gi,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image:url["']/gi,
  ];
  for (const re of patterns) {
    let m;
    while ((m = re.exec(html))) add(m[1]);
  }
  return urls;
}

/** Avito embeds gallery image ids in page HTML / JSON payloads. */
function extractAvitoGalleryUrls(html) {
  const ids = new Set();
  const patterns = [
    /content\.avito\.ma\/classifieds\/images\/(\d+)/g,
    /content\\\.avito\\\.ma\\\/classifieds\\\/images\\\/(\d+)/g,
    /"imageId"\s*:\s*(\d+)/g,
    /"image_id"\s*:\s*(\d+)/g,
  ];
  for (const re of patterns) {
    let m;
    while ((m = re.exec(html))) ids.add(m[1]);
  }
  return [...ids].map(
    (id) => `https://content.avito.ma/classifieds/images/${id}?t=images`,
  );
}

function extractAvitoUrlsFromText(text) {
  const urls = [];
  const seen = new Set();
  const re = /https:\/\/content\.avito\.ma\/classifieds\/images\/(\d+)(?:\?[^)\s"']*)?/gi;
  let m;
  while ((m = re.exec(text))) {
    const url = `https://content.avito.ma/classifieds/images/${m[1]}?t=images`;
    if (!seen.has(url)) {
      seen.add(url);
      urls.push(url);
    }
  }
  return urls;
}

function parsePriceFromOpenGraphDescription(text) {
  return (
    parseMadPriceFromText(text) ||
    (() => {
      const usd = text?.match(/\$\s*(\d[\d\s.,]*)/);
      if (usd) {
        const n = Number(usd[1].replace(/[^\d.]/g, ''));
        if (n > 0) return { priceCents: Math.round(n * 100), currency: 'USD' };
      }
      return null;
    })()
  );
}

function parseJinaReaderTitle(text) {
  const line = text.split('\n').find((l) => l.startsWith('Title:'));
  if (!line) return '';
  return line
    .replace(/^Title:\s*/, '')
    .replace(/\s*-\s*\d[\d\s.,\u202f\u00a0]*\s*DH.*$/i, '')
    .trim();
}

function parsePriceFromJinaReaderText(text) {
  const titleLine = text.split('\n').find((l) => l.startsWith('Title:'));
  return (
    parseMadPriceFromText(titleLine || '') ||
    parseMadPriceFromText(text.slice(0, 8000))
  );
}

/** Public page reader fallback when origin blocks datacenter IPs (e.g. Avito + Cloudflare). */
async function fetchListingMetadataViaJinaReader(url, { timeoutMs = 20000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const readerUrl = `https://r.jina.ai/${url}`;
    const res = await fetch(readerUrl, {
      signal: controller.signal,
      headers: {
        Accept: 'text/plain',
        'User-Agent':
          'Mozilla/5.0 (compatible; MarketplaceExternalBot/1.0; +https://localhost)',
      },
    });
    if (!res.ok) return null;
    const text = await res.text();
    const imageUrls = extractAvitoUrlsFromText(text);
    const titleFromReader = parseJinaReaderTitle(text);
    const price = parsePriceFromJinaReaderText(text);
    if (!imageUrls.length && !titleFromReader && !price) return null;
    return {
      title: titleFromReader,
      description: '',
      imageUrls,
      priceCents: price?.priceCents ?? null,
      currency: price?.currency ?? 'MAD',
      canonicalUrl: url,
      fetchLimited: false,
      viaJinaReader: true,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function extractJsonLdImages(html) {
  const urls = [];
  const blocks = html.match(
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  );
  if (!blocks) return urls;
  for (const block of blocks) {
    const inner = block.replace(/<\/?script[^>]*>/gi, '').trim();
    try {
      const data = JSON.parse(inner);
      const nodes = Array.isArray(data) ? data : [data];
      for (const node of nodes) {
        const img = node?.image;
        if (typeof img === 'string') urls.push(img);
        else if (Array.isArray(img)) {
          for (const item of img) {
            if (typeof item === 'string') urls.push(item);
            else if (item?.url) urls.push(item.url);
          }
        } else if (img?.url) urls.push(img.url);
      }
    } catch {
      /* ignore invalid JSON-LD */
    }
  }
  return urls;
}

function mergeImageUrls(...lists) {
  const bestByKey = new Map();
  for (const list of lists) {
    for (const raw of list || []) {
      if (!raw || typeof raw !== 'string') continue;
      const url = raw.trim();
      if (!url.startsWith('http')) continue;
      const key = facebookImageDedupeKey(url);
      if (!bestByKey.has(key)) bestByKey.set(key, url);
    }
  }
  return [...bestByKey.values()].slice(0, 12);
}

function parsePriceFromHtml(html) {
  const amount =
    pickMetaContent(html, 'product:price:amount') ||
    pickMetaContent(html, 'og:price:amount');
  const currency =
    pickMetaContent(html, 'product:price:currency') ||
    pickMetaContent(html, 'og:price:currency');
  if (!amount) return null;
  const n = Number(String(amount).replace(/[^\d.,]/g, '').replace(',', '.'));
  if (Number.isNaN(n) || n <= 0) return null;
  return {
    priceCents: Math.round(n * 100),
    currency: currency ? String(currency).slice(0, 3).toUpperCase() : 'MAD',
  };
}

function isFacebookUrl(url) {
  try {
    return new URL(url).hostname.toLowerCase().includes('facebook.com');
  } catch {
    return false;
  }
}

function stripSellerContact(text) {
  if (!text) return '';
  return String(text)
    .replace(/(?:tilfoune|telephone|téléphone|tel|whats?app|watsap)\s*[:\-]?\s*\+?\d[\d\s.\-]{6,}/gi, '')
    .replace(/\b0\d{9}\b/g, '')
    .replace(/\+212\d{8,}/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function cleanFacebookDescription(desc, title) {
  let text = stripSellerContact(decodeMetaContent(desc || ''));
  if (!text) return '';
  // Drop redundant title prefix + price/location trailer: "Title - د.م.78000, in City."
  if (title && text.startsWith(title)) {
    text = text.slice(title.length).replace(/^\s*[-–—]\s*/, '');
  }
  text = text
    .replace(/د\.?\s*م\.?\s*\d[\d\s.,]*/g, '')
    .replace(/MAD\s*\d[\d\s.,]*/gi, '')
    .replace(/\bin\s+[^.]{2,120}\.?$/i, '')
    .replace(/^[\s,.\-–—]+|[\s,.\-–—]+$/g, '')
    .trim();
  return text;
}

async function fetchHtml(url, userAgent, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': userAgent,
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'fr-MA,fr;q=0.9,ar;q=0.8,en;q=0.7',
      },
      redirect: 'follow',
    });
    if (!res.ok) return { ok: false, status: res.status, html: '' };
    const html = await res.text();
    return { ok: true, status: res.status, html };
  } catch {
    return { ok: false, status: 0, html: '' };
  } finally {
    clearTimeout(timer);
  }
}

function parseMetadataFromHtml(html, url) {
  if (!html) {
    return {
      title: resolveListingTitle({ title: '', url }),
      description: '',
      imageUrls: [],
      priceCents: null,
      currency: 'MAD',
      location: '',
      canonicalUrl: url,
      fetchLimited: true,
    };
  }
  if (html.includes('Just a moment') && html.includes('cloudflare')) {
    return {
      title: resolveListingTitle({ title: '', url }),
      description: '',
      imageUrls: [],
      priceCents: null,
      currency: 'MAD',
      location: '',
      canonicalUrl: url,
      fetchLimited: true,
    };
  }

  const ogTitle = pickMetaContent(html, 'og:title');
  const ogDescRaw = pickMetaContent(html, 'og:description') || '';
  const title = resolveListingTitle({ title: ogTitle, url });
  const imageUrls = expandAvitoGalleryFromIdGaps(
    mergeImageUrls(
      pickAllMetaImages(html),
      extractAvitoGalleryUrls(html),
      extractJsonLdImages(html),
    ),
  );
  const price =
    parsePriceFromHtml(html) ||
    parsePriceFromOpenGraphDescription(ogDescRaw) ||
    parseMadPriceFromText(ogTitle) ||
    parseMadPriceFromText(ogDescRaw);

  const location = parseFacebookLocationFromText(ogDescRaw);
  const description = isFacebookUrl(url)
    ? cleanFacebookDescription(ogDescRaw, title)
    : ogDescRaw.trim();

  return {
    title,
    description,
    imageUrls,
    priceCents: price?.priceCents ?? null,
    currency: price?.currency ?? 'MAD',
    location,
    canonicalUrl: pickMetaContent(html, 'og:url') || url,
    fetchLimited: false,
    rawOgDescription: ogDescRaw,
  };
}

/**
 * Optional single-URL metadata read (Open Graph + Avito gallery hints). Off by default — see compliance doc.
 */
export async function fetchOpenGraphMetadata(url, { timeoutMs = 12000 } = {}) {
  const meta = await fetchListingPageMetadataWithFallback(url, { timeoutMs });
  if (!meta) return null;
  return {
    title: meta.title,
    image: meta.imageUrls[0] || '',
    images: meta.imageUrls,
    url: meta.canonicalUrl || url,
    priceAmount: meta.priceCents != null ? String(meta.priceCents / 100) : null,
    priceCurrency: meta.currency,
  };
}

export async function fetchListingPageMetadata(url, { timeoutMs = 12000 } = {}) {
  if (isFacebookUrl(url)) {
    // Mobile OG often includes "د.م.78000, in City" under the title; crawler UA often omits price.
    const mobile = await fetchHtml(url, FACEBOOK_MOBILE_UA, timeoutMs);
    let meta = parseMetadataFromHtml(mobile.html, url);
    if (!meta.fetchLimited && (meta.priceCents != null || meta.imageUrls.length)) {
      // If mobile missed images, enrich from crawler UA once.
      if (!meta.imageUrls.length || meta.priceCents == null) {
        const crawler = await fetchHtml(url, FACEBOOK_CRAWLER_UA, timeoutMs);
        const crawlerMeta = parseMetadataFromHtml(crawler.html, url);
        meta = {
          ...meta,
          title: meta.title || crawlerMeta.title,
          description: meta.description || crawlerMeta.description,
          priceCents: meta.priceCents ?? crawlerMeta.priceCents,
          currency: meta.currency || crawlerMeta.currency,
          location: meta.location || crawlerMeta.location,
          imageUrls: mergeImageUrls(meta.imageUrls, crawlerMeta.imageUrls),
          fetchLimited: meta.fetchLimited && crawlerMeta.fetchLimited,
        };
      }
    } else {
      const crawler = await fetchHtml(url, FACEBOOK_CRAWLER_UA, timeoutMs);
      const crawlerMeta = parseMetadataFromHtml(crawler.html, url);
      meta = {
        ...crawlerMeta,
        priceCents: meta.priceCents ?? crawlerMeta.priceCents,
        location: meta.location || crawlerMeta.location,
        imageUrls: mergeImageUrls(meta.imageUrls, crawlerMeta.imageUrls),
        description: meta.description || crawlerMeta.description,
        title: meta.title !== 'Annonce externe' ? meta.title : crawlerMeta.title,
      };
    }

    // Always try headless gallery for Facebook — OG/crawler usually only have the cover.
    // (Some listings put slider photos on CDN paths we do not see in OG at all.)
    const gallery = await fetchFacebookMarketplaceGallery(url, {
      timeoutMs: Math.max(55000, timeoutMs * 4),
    });
    if (gallery.length) {
      meta = {
        ...meta,
        imageUrls: mergeImageUrls(gallery, meta.imageUrls),
      };
    }
    return meta;
  }

  const res = await fetchHtml(url, userAgentForMetadataFetch(url), timeoutMs);
  if (!res.ok) {
    return {
      title: resolveListingTitle({ title: '', url }),
      description: '',
      imageUrls: [],
      priceCents: null,
      currency: 'MAD',
      location: '',
      canonicalUrl: url,
      fetchLimited: true,
      httpStatus: res.status,
    };
  }
  return parseMetadataFromHtml(res.html, url);
}

function shouldTryJinaFallback(url, meta) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (host.includes('facebook.com')) return false;
    if (!host.includes('avito.ma')) return false;
  } catch {
    return false;
  }
  if (meta?.fetchLimited) return true;
  return (meta?.imageUrls?.length ?? 0) <= 1;
}

function expandAvitoGalleryFromIdGaps(imageUrls) {
  const ids = imageUrls
    .map((u) => {
      const m = u.match(/classifieds\/images\/(\d+)/);
      return m ? Number(m[1]) : NaN;
    })
    .filter((n) => Number.isFinite(n));
  if (ids.length < 2) return imageUrls;
  const min = Math.min(...ids);
  const max = Math.max(...ids);
  const span = max - min;
  if (span <= 0 || span > 15) return imageUrls;
  const expanded = [];
  for (let id = min; id <= max; id += 1) {
    expanded.push(`https://content.avito.ma/classifieds/images/${id}?t=images`);
  }
  return mergeImageUrls(imageUrls, expanded);
}

function mergeListingMetadata(primary, fallback, url) {
  if (!fallback) return primary;
  const mergedTitle = resolveListingTitle({
    title: fallback.title || primary.title,
    url: url || primary.canonicalUrl || fallback.canonicalUrl,
  });
  return {
    ...primary,
    title: mergedTitle,
    description: primary.description || fallback.description,
    priceCents: primary.priceCents ?? fallback.priceCents ?? null,
    currency: primary.currency || fallback.currency || 'MAD',
    imageUrls: expandAvitoGalleryFromIdGaps(
      mergeImageUrls(primary.imageUrls || [], fallback.imageUrls || []),
    ),
    fetchLimited: primary.fetchLimited && !(fallback.imageUrls?.length > 0),
    rawSources: {
      ...(primary.rawSources || {}),
      ...(fallback.viaJinaReader ? { jinaReader: true } : {}),
    },
  };
}

export async function fetchListingPageMetadataWithFallback(url, options) {
  const primary = await fetchListingPageMetadata(url, options);
  if (!shouldTryJinaFallback(url, primary)) return primary;
  const jina = await fetchListingMetadataViaJinaReader(url, options);
  return mergeListingMetadata(primary, jina, url);
}
