import api, { mapApiError, silentRequest, unwrap } from '../api/client';

export async function fetchListingComments(listingId, { page = 1, limit = 50 } = {}) {
  if (!listingId) return { comments: [], total: 0, page: 1, limit };
  try {
    const data = unwrap(
      await api.get(`/listings/${listingId}/comments`, {
        params: { page, limit },
        ...silentRequest,
      }),
    );
    return {
      comments: Array.isArray(data?.comments) ? data.comments : [],
      total: typeof data?.total === 'number' ? data.total : 0,
      page: data?.page ?? page,
      limit: data?.limit ?? limit,
    };
  } catch (err) {
    throw new Error(mapApiError(err));
  }
}

export async function createListingComment(listingId, payload) {
  if (!listingId) throw new Error('Missing listing id');
  try {
    const data = unwrap(
      await api.post(`/listings/${listingId}/comments`, payload, silentRequest),
    );
    return data?.comment ?? null;
  } catch (err) {
    throw new Error(mapApiError(err));
  }
}

export async function deleteListingComment(listingId, commentId) {
  if (!listingId || !commentId) throw new Error('Missing listing or comment id');
  try {
    await api.delete(`/listings/${listingId}/comments/${commentId}`, silentRequest);
  } catch (err) {
    throw new Error(mapApiError(err));
  }
}
