import { useQuery } from '@tanstack/react-query';
import { queryKeys } from './keys';
import {
  fetchExternalListings,
  fetchExternalListingById,
  fetchExternalPublicConfig,
  fetchExternalAdminConfig,
  fetchAdminExternalListings,
  fetchExternalSyncLog,
  fetchAiDraftJobs,
} from '../services/externalListings';

export function useExternalListingDetail(id, options = {}) {
  return useQuery({
    queryKey: queryKeys.external.detail(id),
    queryFn: () => fetchExternalListingById(id),
    enabled: !!id,
    ...options,
  });
}

export function useExternalListings(filters, options = {}) {
  return useQuery({
    queryKey: queryKeys.external.list(filters),
    queryFn: () => fetchExternalListings(filters),
    staleTime: 5 * 60 * 1000,
    ...options,
  });
}

export function useExternalPublicConfig(categoryId, options = {}) {
  return useQuery({
    queryKey: queryKeys.external.config(categoryId),
    queryFn: () => fetchExternalPublicConfig(categoryId),
    staleTime: 60 * 1000,
    ...options,
  });
}

export function useExternalAdminConfig(options = {}) {
  return useQuery({
    queryKey: queryKeys.external.adminConfig(),
    queryFn: fetchExternalAdminConfig,
    ...options,
  });
}

export function useAdminExternalListings(filters, options = {}) {
  return useQuery({
    queryKey: queryKeys.external.adminList(filters),
    queryFn: () => fetchAdminExternalListings(filters),
    ...options,
  });
}

export function useExternalSyncLog(options = {}) {
  return useQuery({
    queryKey: queryKeys.external.fetches(),
    queryFn: () => fetchExternalSyncLog({ limit: 20 }),
    ...options,
  });
}

export function useAiDraftJobs(filters = {}, options = {}) {
  return useQuery({
    queryKey: queryKeys.aiDrafts.jobs(filters),
    queryFn: () => fetchAiDraftJobs(filters),
    refetchInterval: 4000,
    ...options,
  });
}
