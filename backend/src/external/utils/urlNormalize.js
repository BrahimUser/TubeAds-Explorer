import crypto from 'crypto';
import { ValidationError } from '../../utils/AppError.js';

/** Facebook Marketplace only — Avito URLs are rejected. */
const ALLOWED_HOSTS = new Set([
  'facebook.com',
  'www.facebook.com',
  'm.facebook.com',
]);

export function isFacebookMarketplaceItemUrl(raw) {
  try {
    const url = new URL(String(raw).trim());
    const host = url.hostname.toLowerCase();
    if (!host.includes('facebook.com')) return false;
    return /\/marketplace\/item\//i.test(url.pathname);
  } catch {
    return false;
  }
}

export function normalizeExternalUrl(raw) {
  let url;
  try {
    url = new URL(String(raw).trim());
  } catch {
    throw new ValidationError('Invalid URL');
  }
  if (url.protocol !== 'https:') {
    throw new ValidationError('Only HTTPS URLs are allowed');
  }
  const host = url.hostname.toLowerCase();
  if (host.includes('avito.ma')) {
    throw new ValidationError('Avito.ma listings are not supported. Use Facebook Marketplace item URLs only.');
  }
  if (!ALLOWED_HOSTS.has(host)) {
    throw new ValidationError('Only Facebook Marketplace HTTPS URLs are allowed');
  }
  if (!/\/marketplace\//i.test(url.pathname)) {
    throw new ValidationError('URL must be a Facebook Marketplace link');
  }
  if (!/\/marketplace\/item\//i.test(url.pathname)) {
    throw new ValidationError('URL must be a Facebook Marketplace item page (/marketplace/item/...)');
  }
  url.hash = '';
  const trackingParams = ['utm_source', 'utm_medium', 'utm_campaign', 'fbclid', 'gclid'];
  for (const p of trackingParams) url.searchParams.delete(p);
  return url.toString();
}

export function externalIdFromUrl(url) {
  const normalized = normalizeExternalUrl(url);
  return crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 32);
}

export function detectSourceIdFromUrl(url) {
  const host = new URL(url).hostname.toLowerCase();
  if (host.includes('facebook.com')) return 'facebook_marketplace';
  return 'manual';
}
