import api, { setTokens, unwrap, mapApiError } from '../api/client';
import { parseAd } from './listings';
import { buildMoroccoE164 } from './phonePasswordAuth';

export async function fetchListingClaim(token) {
  if (!token) throw new Error('Missing claim token');
  const res = await api.get(`/listings/claim/${encodeURIComponent(token)}`);
  const data = unwrap(res);
  if (!data?.listing) throw new Error('Claim listing not found');
  return {
    listing: parseAd(data.listing.id, data.listing),
    expiresAt: data.expiresAt || null,
  };
}

/**
 * Claim an AI-draft listing: update fields + register/login with phone+password.
 * Sets JWT tokens on success.
 */
export async function submitListingClaim(token, payload) {
  if (!token) throw new Error('Missing claim token');
  const phone = String(payload?.phone || '').trim();
  if (!buildMoroccoE164(phone)) {
    throw new Error('Invalid phone number.');
  }
  if (!payload?.password || String(payload.password).length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }

  try {
    const res = await api.post(`/listings/claim/${encodeURIComponent(token)}`, {
      phone,
      password: payload.password,
      title: payload.title,
      description: payload.description,
      priceCents: payload.priceCents,
      category: payload.category,
      city: payload.city,
      currency: payload.currency,
    });
    const data = unwrap(res);
    setTokens({ accessToken: data.accessToken, refreshToken: data.refreshToken });
    return {
      listing: data.listing ? parseAd(data.listing.id, data.listing) : null,
      user: data.user || null,
    };
  } catch (err) {
    throw new Error(mapApiError(err));
  }
}
