import { useQuery } from '@tanstack/react-query';
import { fetchListingComments } from '../services/comments';
import { queryKeys } from './keys';

export function useListingComments(listingId, { enabled = true } = {}) {
  return useQuery({
    queryKey: queryKeys.comments.list(listingId),
    queryFn: () => fetchListingComments(listingId),
    enabled: enabled && !!listingId,
  });
}
