import api, { silentRequest, unwrap, mapApiError } from '../api/client';
import { displayExternalTitle } from './externalListingsDisplay';

export function parseExternalListing(d) {
  if (!d) return null;
  const row = {
    id: d.id,
    sourceId: d.sourceId,
    sourceName: d.sourceName || d.sourceId,
    categoryId: d.categoryId,
    title: d.title || '',
    description: d.description || '',
    priceCents: (() => {
      if (d.priceCents == null || d.priceCents === '') return null;
      const n = Number(d.priceCents);
      return Number.isFinite(n) && n > 0 ? n : null;
    })(),
    currency: d.currency || 'MAD',
    location: d.location || '',
    thumbnailUrl: d.thumbnailUrl || '',
    imageUrls: d.imageUrls || [],
    originalUrl: d.originalUrl,
    status: d.status,
    collectedAt: d.collectedAt,
  };
  return { ...row, title: displayExternalTitle(row) || row.title };
}

export async function fetchExternalListings(params) {
  const res = await api.get('/external-listings', { ...silentRequest, params });
  const data = unwrap(res);
  return {
    items: (data.items || []).map(parseExternalListing),
    pagination: data.pagination,
    config: data.config,
  };
}

export async function fetchExternalListingById(id) {
  const res = await api.get(`/external-listings/${id}`, silentRequest);
  return parseExternalListing(unwrap(res).listing);
}

export async function fetchExternalPublicConfig(categoryId) {
  const res = await api.get('/external-listings/config', {
    ...silentRequest,
    params: categoryId ? { categoryId } : {},
  });
  return unwrap(res).config;
}

export async function fetchExternalAdminConfig() {
  const res = await api.get('/admin/external/config', silentRequest);
  return unwrap(res);
}

export async function updateExternalGlobalConfig(body) {
  const res = await api.patch('/admin/external/config/global', body);
  return unwrap(res);
}

export async function updateExternalCategoryConfig(categoryId, body) {
  const res = await api.patch(`/admin/external/config/categories/${categoryId}`, body);
  return unwrap(res);
}

export async function updateExternalMapping(categoryId, sourceId, body) {
  const res = await api.patch(
    `/admin/external/config/mappings/${categoryId}/${sourceId}`,
    body,
  );
  return unwrap(res);
}

export async function fetchAdminExternalListings(params) {
  const res = await api.get('/admin/external/listings', { ...silentRequest, params });
  const data = unwrap(res);
  return {
    items: (data.items || []).map(parseExternalListing),
    pagination: data.pagination,
  };
}

export async function createExternalListing(body) {
  const res = await api.post('/admin/external/listings', body);
  return parseExternalListing(unwrap(res).listing);
}

export async function bulkCreateExternalListings(body) {
  const res = await api.post('/admin/external/listings/bulk', body);
  return unwrap(res);
}

export async function approveExternalListing(id) {
  const res = await api.post(`/admin/external/listings/${id}/approve`);
  return parseExternalListing(unwrap(res).listing);
}

export async function rejectExternalListing(id) {
  const res = await api.post(`/admin/external/listings/${id}/reject`);
  return parseExternalListing(unwrap(res).listing);
}

export async function updateExternalListing(id, body) {
  const res = await api.patch(`/admin/external/listings/${id}`, body);
  return parseExternalListing(unwrap(res).listing);
}

export async function refreshExternalListingMetadata(id) {
  const res = await api.post(`/admin/external/listings/${id}/refresh-metadata`);
  return parseExternalListing(unwrap(res).listing);
}

export async function runExternalDiscover(categoryId, body = {}) {
  const res = await api.post(`/admin/external/discover/${categoryId}`, body);
  return unwrap(res).fetch;
}

export async function fetchExternalSyncLog(params) {
  const res = await api.get('/admin/external/fetches', { ...silentRequest, params });
  return unwrap(res);
}

export async function enqueueAiDraft(externalListingId, body = {}) {
  const res = await api.post(`/admin/ai-drafts/listings/${externalListingId}/ai-draft`, body);
  return unwrap(res).job;
}

export async function fetchAiDraftJobs(params = {}) {
  const res = await api.get('/admin/ai-drafts/jobs', { ...silentRequest, params });
  return unwrap(res);
}

export { mapApiError as mapExternalApiError };
