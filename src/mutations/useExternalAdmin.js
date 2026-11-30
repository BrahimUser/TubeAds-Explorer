import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '../queries/keys';
import {
  updateExternalGlobalConfig,
  updateExternalCategoryConfig,
  updateExternalMapping,
  createExternalListing,
  bulkCreateExternalListings,
  approveExternalListing,
  rejectExternalListing,
  runExternalDiscover,
  enqueueAiDraft,
  updateExternalListing,
  refreshExternalListingMetadata,
} from '../services/externalListings';

function invalidateExternal(queryClient) {
  queryClient.invalidateQueries({ queryKey: queryKeys.external.all });
  queryClient.invalidateQueries({ queryKey: queryKeys.aiDrafts.all });
  queryClient.invalidateQueries({ queryKey: queryKeys.listings.all });
}

export function useUpdateExternalGlobal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: updateExternalGlobalConfig,
    onSuccess: () => invalidateExternal(queryClient),
  });
}

export function useUpdateExternalCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ categoryId, body }) => updateExternalCategoryConfig(categoryId, body),
    onSuccess: () => invalidateExternal(queryClient),
  });
}

export function useUpdateExternalMapping() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ categoryId, sourceId, body }) =>
      updateExternalMapping(categoryId, sourceId, body),
    onSuccess: () => invalidateExternal(queryClient),
  });
}

export function useCreateExternalListing() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createExternalListing,
    onSuccess: () => invalidateExternal(queryClient),
  });
}

export function useBulkCreateExternalListings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: bulkCreateExternalListings,
    onSuccess: () => invalidateExternal(queryClient),
  });
}

export function useApproveExternalListing() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: approveExternalListing,
    onSuccess: () => invalidateExternal(queryClient),
  });
}

export function useRejectExternalListing() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: rejectExternalListing,
    onSuccess: () => invalidateExternal(queryClient),
  });
}

export function useUpdateExternalListing() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }) => updateExternalListing(id, body),
    onSuccess: () => invalidateExternal(queryClient),
  });
}

export function useRefreshExternalListingMetadata() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: refreshExternalListingMetadata,
    onSuccess: () => invalidateExternal(queryClient),
  });
}

export function useRunExternalDiscover() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ categoryId, body }) => runExternalDiscover(categoryId, body),
    onSuccess: () => invalidateExternal(queryClient),
  });
}

export function useEnqueueAiDraft() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (externalListingId) => enqueueAiDraft(externalListingId),
    onSuccess: () => invalidateExternal(queryClient),
  });
}
