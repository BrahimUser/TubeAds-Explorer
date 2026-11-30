import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createListingComment, deleteListingComment } from '../services/comments';
import { queryKeys } from '../queries/keys';

export function useCreateListingComment(listingId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) => createListingComment(listingId, payload),
    onSuccess: (comment) => {
      if (!listingId || !comment) return;
      const key = queryKeys.comments.list(listingId);
      queryClient.setQueryData(key, (prev) => {
        const comments = Array.isArray(prev?.comments) ? prev.comments : [];
        if (comments.some((c) => c.id === comment.id)) {
          return prev;
        }
        return {
          ...(prev || {}),
          comments: [comment, ...comments],
          total: (typeof prev?.total === 'number' ? prev.total : comments.length) + 1,
        };
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.comments.list(listingId) });
    },
    meta: { showGlobalLoader: false },
  });
}

export function useDeleteListingComment(listingId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (commentId) => deleteListingComment(listingId, commentId),
    onSuccess: (_data, commentId) => {
      if (!listingId || !commentId) return;
      const key = queryKeys.comments.list(listingId);
      queryClient.setQueryData(key, (prev) => {
        const comments = Array.isArray(prev?.comments) ? prev.comments : [];
        const next = comments.filter((c) => c.id !== commentId);
        return {
          ...(prev || {}),
          comments: next,
          total: Math.max(0, (typeof prev?.total === 'number' ? prev.total : comments.length) - 1),
        };
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.comments.list(listingId) });
    },
    meta: { showGlobalLoader: false },
  });
}
