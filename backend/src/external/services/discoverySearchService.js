import { env } from '../../config/env.js';
import { ValidationError } from '../../utils/AppError.js';

import { isFacebookMarketplaceItemUrl } from '../utils/urlNormalize.js';

/**
 * Search-assisted URL discovery via permitted search APIs (Facebook Marketplace only).
 */
export async function discoverListingUrls({ query, limit = 5 }) {
  const capped = Math.min(Math.max(1, limit), 20);
  const q = String(query || '').trim();
  if (!q) throw new ValidationError('Discovery query is required');

  let results;
  if (env.external.googleCseApiKey && env.external.googleCseCx) {
    results = await googleCustomSearch(q, Math.min(capped * 2, 10));
  } else if (env.external.bingSearchApiKey) {
    results = await bingWebSearch(q, Math.min(capped * 2, 20));
  } else {
    throw new ValidationError(
      'Discovery search is not configured. Set EXTERNAL_GOOGLE_CSE_API_KEY + EXTERNAL_GOOGLE_CSE_CX or EXTERNAL_BING_SEARCH_API_KEY.',
    );
  }

  return results
    .filter((item) => item.url && isFacebookMarketplaceItemUrl(item.url))
    .slice(0, capped);
}

async function googleCustomSearch(query, limit) {
  const params = new URLSearchParams({
    key: env.external.googleCseApiKey,
    cx: env.external.googleCseCx,
    q: query,
    num: String(Math.min(limit, 10)),
  });
  const res = await fetch(`https://www.googleapis.com/customsearch/v1?${params}`);
  if (!res.ok) {
    const text = await res.text();
    throw new ValidationError(`Google CSE error: ${res.status} ${text.slice(0, 200)}`);
  }
  const data = await res.json();
  return (data.items || [])
    .map((item) => ({
      url: item.link,
      title: item.title,
      snippet: item.snippet,
    }))
    .filter((item) => item.url);
}

async function bingWebSearch(query, limit) {
  const params = new URLSearchParams({ q: query, count: String(Math.min(limit, 20)) });
  const res = await fetch(`https://api.bing.microsoft.com/v7.0/search?${params}`, {
    headers: { 'Ocp-Apim-Subscription-Key': env.external.bingSearchApiKey },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new ValidationError(`Bing search error: ${res.status} ${text.slice(0, 200)}`);
  }
  const data = await res.json();
  return (data.webPages?.value || []).map((item) => ({
    url: item.url,
    title: item.name,
    snippet: item.snippet,
  }));
}

export function buildDiscoveryQuery({ mapping, cityLabel }) {
  const keywords = mapping?.searchKeywords || '';
  // Facebook Marketplace only (Avito discovery disabled)
  const site = 'facebook.com/marketplace';
  const parts = [`site:${site}`, keywords];
  if (cityLabel) parts.push(cityLabel);
  return parts.filter(Boolean).join(' ');
}
