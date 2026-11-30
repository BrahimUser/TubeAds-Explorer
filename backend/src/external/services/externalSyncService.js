import { ConflictError, NotFoundError, ValidationError } from '../../utils/AppError.js';
import { externalRepository } from '../repositories/externalRepository.js';
import { externalConfigService } from './externalConfigService.js';
import { resolveListingTitle } from '../utils/listingTitle.js';
import { extractExternalListingFromMetadata } from '../../ai/extractExternalListing.js';
import { mirrorImageList } from '../utils/mirrorRemoteImage.js';
import {
  buildDiscoveryQuery,
  discoverListingUrls,
} from './discoverySearchService.js';
import {
  detectSourceIdFromUrl,
  externalIdFromUrl,
  normalizeExternalUrl,
} from '../utils/urlNormalize.js';
import { mapExternalListing } from '../utils/mapExternalListing.js';
import { fetchListingPageMetadataWithFallback } from './openGraphService.js';

function expiresAtFromTtl(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d;
}

async function assertSlotAvailable(categoryId) {
  const limits = await externalConfigService.resolveEffectiveLimits(categoryId);
  const occupied = await externalRepository.countOccupiedSlots(categoryId);
  if (occupied >= limits.maxListings) {
    throw new ValidationError(
      `Category already has the maximum of ${limits.maxListings} external listings (active + pending).`,
    );
  }
}

/**
 * Fetch public OG metadata (when enabled), then use AI to normalize title/description/price.
 * Facebook lookaside images are mirrored to /uploads so browsers can display them.
 */
async function applyListingMetadata(listingData, url, ogEnabled) {
  let data = {
    ...listingData,
    title: resolveListingTitle({ title: listingData.title, url }),
  };

  let pageMetadata = null;
  if (ogEnabled) {
    pageMetadata = await fetchListingPageMetadataWithFallback(url);
    if (pageMetadata) {
      data = {
        ...data,
        title: pageMetadata.title || data.title,
        description: listingData.description || pageMetadata.description || null,
        thumbnailUrl: pageMetadata.imageUrls?.[0] || listingData.thumbnailUrl || '',
        location: listingData.location || pageMetadata.location || '',
        rawMetadata: {
          ...(listingData.rawMetadata || {}),
          pageMetadata,
        },
      };
      // Keep admin-provided price; FB public OG often omits price entirely.
      if (listingData.priceCents == null && pageMetadata.priceCents != null) {
        data.priceCents = pageMetadata.priceCents;
        data.currency = pageMetadata.currency || data.currency;
      }
      data._imageUrls = pageMetadata.imageUrls;
    }
  }

  const extracted = await extractExternalListingFromMetadata({
    url,
    categoryId: data.categoryId,
    title: data.title,
    description: data.description,
    priceCents: data.priceCents,
    currency: data.currency,
    location: data.location,
    pageMetadata,
  });

  // Prefer an explicit admin price over AI/heuristics when provided.
  const adminPrice =
    listingData.priceCents != null && Number(listingData.priceCents) > 0
      ? Number(listingData.priceCents)
      : null;

  data = {
    ...data,
    title: resolveListingTitle({ title: extracted.title, url }),
    description: extracted.description || data.description || null,
    priceCents:
      adminPrice ??
      (extracted.priceCents != null ? extracted.priceCents : data.priceCents ?? null),
    currency: extracted.currency || data.currency || 'MAD',
    location:
      (listingData.location && String(listingData.location).trim()) ||
      extracted.location ||
      data.location ||
      pageMetadata?.location ||
      '',
    rawMetadata: {
      ...(data.rawMetadata || {}),
      aiExtract: {
        usedAi: extracted.usedAi,
        categoryLabel: extracted.categoryLabel,
        at: new Date().toISOString(),
        priceSource:
          adminPrice != null
            ? 'admin'
            : extracted.priceCents != null || pageMetadata?.priceCents != null
              ? 'ai_or_meta'
              : 'none',
      },
    },
  };

  const candidateImages = [
    ...(Array.isArray(data._imageUrls) ? data._imageUrls : []),
    data.thumbnailUrl,
    listingData.thumbnailUrl,
  ].filter(Boolean);
  // Deduplicate before mirror — otherwise the same FB photo becomes N /uploads files.
  const mirrored = await mirrorImageList(candidateImages);
  if (mirrored.length) {
    data._imageUrls = mirrored;
    data.thumbnailUrl = mirrored[0];
  }

  return data;
}

export const externalSyncService = {
  async createManualListing(body, adminUserId) {
    const categoryId = body.categoryId;
    if (!categoryId) throw new ValidationError('categoryId is required');

    const limits = await externalConfigService.resolveEffectiveLimits(categoryId);
    if (!limits.globalEnabled) {
      throw new ValidationError('External listings are disabled globally');
    }

    const originalUrl = normalizeExternalUrl(body.originalUrl);
    const sourceId = body.sourceId || detectSourceIdFromUrl(originalUrl);
    const externalId = externalIdFromUrl(originalUrl);

    const existing = await externalRepository.findBySourceAndExternalId(sourceId, externalId);
    const reusableStatuses = new Set(['REJECTED', 'REMOVED', 'EXPIRED', 'UNAVAILABLE']);
    if (existing && !reusableStatuses.has(existing.status)) {
      throw new ConflictError('This external listing URL is already registered');
    }

    // New rows and revived rejected/removed rows both consume a queue/active slot.
    await assertSlotAvailable(categoryId);

    let data = await applyListingMetadata(
      {
        sourceId,
        externalId,
        categoryId,
        title: resolveListingTitle({ title: body.title?.trim(), url: originalUrl }),
        description: body.description?.trim() || null,
        priceCents: body.priceCents != null ? Number(body.priceCents) : null,
        currency: body.currency || 'MAD',
        location: body.location?.trim() || '',
        thumbnailUrl: body.thumbnailUrl?.trim() || '',
        sellerName: '',
        originalUrl,
        status: body.autoApprove ? 'ACTIVE' : 'PENDING_REVIEW',
        expiresAt: expiresAtFromTtl(limits.ttlDays),
        rawMetadata: body.rawMetadata || null,
        reviewedBy: body.autoApprove ? adminUserId : null,
        reviewedAt: body.autoApprove ? new Date() : null,
        collectedAt: new Date(),
      },
      originalUrl,
      limits.ogEnabled,
    );

    let imageUrls = Array.isArray(body.imageUrls) ? body.imageUrls.slice(0, 12) : [];
    if (!imageUrls.length && data._imageUrls?.length) {
      imageUrls = data._imageUrls.slice(0, 12);
    }
    delete data._imageUrls;
    if (!imageUrls.length && data.thumbnailUrl) {
      imageUrls = [data.thumbnailUrl];
    }

    if (existing) {
      // Do not change immutable identity fields on revive
      delete data.sourceId;
      delete data.externalId;
      delete data.originalUrl;
      const row = await externalRepository.updateListing(existing.id, data, imageUrls);
      return mapExternalListing(row);
    }

    const row = await externalRepository.createListing(data, imageUrls);
    return mapExternalListing(row);
  },

  async createManualBulk(urls, categoryId, adminUserId, { autoApprove = false, priceCents = null } = {}) {
    const list = Array.isArray(urls) ? urls : String(urls).split(/[\n,]+/).map((s) => s.trim()).filter(Boolean);
    const limits = await externalConfigService.resolveEffectiveLimits(categoryId);
    const results = { added: [], duplicates: [], errors: [] };
    const price =
      priceCents != null && Number.isFinite(Number(priceCents)) && Number(priceCents) > 0
        ? Number(priceCents)
        : null;

    for (const raw of list) {
      try {
        const occupied = await externalRepository.countOccupiedSlots(categoryId);
        if (occupied >= limits.maxListings) {
          results.errors.push({ url: raw, message: 'Category slot limit reached' });
          break;
        }
        const item = await this.createManualListing(
          {
            categoryId,
            originalUrl: raw,
            autoApprove,
            priceCents: price,
          },
          adminUserId,
        );
        results.added.push(item);
      } catch (e) {
        if (e.statusCode === 409) results.duplicates.push(raw);
        else results.errors.push({ url: raw, message: e.message });
      }
    }
    return results;
  },

  async updateListing(id, body) {
    const existing = await externalRepository.findListingById(id);
    if (!existing) throw new NotFoundError('External listing not found');

    const data = {};
    if (body.title !== undefined) data.title = body.title;
    if (body.description !== undefined) data.description = body.description;
    if (body.priceCents !== undefined) data.priceCents = body.priceCents;
    if (body.location !== undefined) data.location = body.location;
    if (body.thumbnailUrl !== undefined) data.thumbnailUrl = body.thumbnailUrl;
    if (body.categoryId !== undefined) data.categoryId = body.categoryId;

    const row = await externalRepository.updateListing(
      id,
      data,
      body.imageUrls !== undefined ? body.imageUrls : undefined,
    );
    return mapExternalListing(row);
  },

  async approveListing(id, adminUserId) {
    const existing = await externalRepository.findListingById(id);
    if (!existing) throw new NotFoundError('External listing not found');
    if (existing.status === 'REJECTED' || existing.status === 'EXPIRED') {
      await assertSlotAvailable(existing.categoryId);
    }

    const limits = await externalConfigService.resolveEffectiveLimits(existing.categoryId);
    let approvePatch = {
      status: 'ACTIVE',
      reviewedBy: adminUserId,
      reviewedAt: new Date(),
      expiresAt: expiresAtFromTtl(limits.ttlDays),
      title: resolveListingTitle({ title: existing.title, url: existing.originalUrl }),
    };
    if (limits.ogEnabled) {
      const enriched = await applyListingMetadata(
        {
          categoryId: existing.categoryId,
          title: existing.title,
          description: existing.description,
          priceCents: existing.priceCents,
          currency: existing.currency,
          location: existing.location,
          thumbnailUrl: existing.thumbnailUrl,
          rawMetadata: existing.rawMetadata,
        },
        existing.originalUrl,
        true,
      );
      const imageUrls = enriched._imageUrls?.length
        ? enriched._imageUrls.slice(0, 12)
        : undefined;
      delete enriched._imageUrls;
      approvePatch = {
        ...approvePatch,
        title: enriched.title || approvePatch.title,
        description: enriched.description || existing.description,
        thumbnailUrl: enriched.thumbnailUrl || existing.thumbnailUrl,
        priceCents: enriched.priceCents ?? existing.priceCents,
        currency: enriched.currency || existing.currency,
        location: enriched.location || existing.location,
        rawMetadata: enriched.rawMetadata,
      };
      const row = await externalRepository.updateListing(id, approvePatch, imageUrls);
      return mapExternalListing(row);
    }
    // OG off: still run AI on stored fields
    const extracted = await extractExternalListingFromMetadata({
      url: existing.originalUrl,
      categoryId: existing.categoryId,
      title: existing.title,
      description: existing.description,
      priceCents: existing.priceCents,
      currency: existing.currency,
      location: existing.location,
      pageMetadata: existing.rawMetadata?.pageMetadata || null,
    });
    approvePatch = {
      ...approvePatch,
      title: resolveListingTitle({ title: extracted.title, url: existing.originalUrl }),
      description: extracted.description || existing.description,
      priceCents: extracted.priceCents ?? existing.priceCents,
      currency: extracted.currency || existing.currency,
      location: extracted.location || existing.location,
      rawMetadata: {
        ...(existing.rawMetadata || {}),
        aiExtract: {
          usedAi: extracted.usedAi,
          categoryLabel: extracted.categoryLabel,
          at: new Date().toISOString(),
        },
      },
    };
    const row = await externalRepository.updateListing(id, approvePatch);
    return mapExternalListing(row);
  },

  async rejectListing(id, adminUserId) {
    const existing = await externalRepository.findListingById(id);
    if (!existing) throw new NotFoundError('External listing not found');
    const row = await externalRepository.updateListing(id, {
      status: 'REJECTED',
      reviewedBy: adminUserId,
      reviewedAt: new Date(),
    });
    return mapExternalListing(row);
  },

  async removeListing(id) {
    const existing = await externalRepository.findListingById(id);
    if (!existing) throw new NotFoundError('External listing not found');
    const row = await externalRepository.updateListing(id, { status: 'REMOVED' });
    return mapExternalListing(row);
  },

  async refreshListingMetadata(id) {
    const existing = await externalRepository.findListingById(id);
    if (!existing) throw new NotFoundError('External listing not found');
    const limits = await externalConfigService.resolveEffectiveLimits(existing.categoryId);
    if (!limits.ogEnabled) {
      throw new ValidationError('Open Graph metadata fetch is disabled in global settings');
    }
    const enriched = await applyListingMetadata(
      {
        categoryId: existing.categoryId,
        title: existing.title,
        description: existing.description,
        priceCents: existing.priceCents,
        currency: existing.currency,
        location: existing.location,
        thumbnailUrl: existing.thumbnailUrl,
        rawMetadata: existing.rawMetadata,
      },
      existing.originalUrl,
      true,
    );
    const imageUrls = enriched._imageUrls?.length
      ? enriched._imageUrls.slice(0, 12)
      : existing.thumbnailUrl
        ? [existing.thumbnailUrl]
        : undefined;
    delete enriched._imageUrls;
    const row = await externalRepository.updateListing(
      id,
      {
        title: enriched.title || resolveListingTitle({ title: existing.title, url: existing.originalUrl }),
        description: enriched.description || existing.description,
        thumbnailUrl: enriched.thumbnailUrl || existing.thumbnailUrl,
        priceCents: enriched.priceCents != null ? enriched.priceCents : existing.priceCents,
        currency: enriched.currency || existing.currency,
        location: enriched.location || existing.location,
        rawMetadata: enriched.rawMetadata,
        collectedAt: new Date(),
      },
      imageUrls,
    );
    return mapExternalListing(row);
  },

  async runDiscovery(categoryId, { sourceId = 'facebook_marketplace', cityLabel = '' } = {}) {
    const limits = await externalConfigService.resolveEffectiveLimits(categoryId);
    if (!limits.globalEnabled || !limits.categoryEnabled) {
      throw new ValidationError('External listings are not enabled for this category');
    }

    const mappings = await externalRepository.listMappings(categoryId);
    const mapping = mappings.find((m) => m.sourceId === sourceId);
    if (!mapping) throw new ValidationError('No category mapping for this source');

    const remaining =
      limits.maxListings - (await externalRepository.countOccupiedSlots(categoryId));
    if (remaining <= 0) {
      throw new ValidationError('No free slots in this category');
    }

    const fetchRow = await externalRepository.createFetch({
      sourceId,
      categoryId,
      status: 'RUNNING',
    });

    const stats = {
      fetchedCount: 0,
      addedCount: 0,
      duplicateCount: 0,
      rejectedCount: 0,
    };

    try {
      const query = buildDiscoveryQuery({ mapping, cityLabel });
      await externalRepository.addFetchEvent(fetchRow.id, 'info', `Query: ${query}`);

      const candidates = await discoverListingUrls({ query, limit: remaining });
      stats.fetchedCount = candidates.length;

      for (const cand of candidates) {
        try {
          const url = normalizeExternalUrl(cand.url);
          const extId = externalIdFromUrl(url);
          const src = detectSourceIdFromUrl(url);
          const dup = await externalRepository.findBySourceAndExternalId(src, extId);
          const reusable = new Set(['REJECTED', 'REMOVED', 'EXPIRED', 'UNAVAILABLE']);
          if (dup && !reusable.has(dup.status)) {
            stats.duplicateCount += 1;
            continue;
          }
          if (stats.addedCount >= remaining) {
            break;
          }

          let data = {
            sourceId: src,
            externalId: extId,
            categoryId,
            title: resolveListingTitle({ title: cand.title?.trim(), url }),
            description: cand.snippet?.trim() || null,
            originalUrl: url,
            status: 'PENDING_REVIEW',
            expiresAt: expiresAtFromTtl(limits.ttlDays),
            rawMetadata: { discovery: cand },
            collectedAt: new Date(),
            reviewedBy: null,
            reviewedAt: null,
          };
          data = await applyListingMetadata(data, url, limits.ogEnabled);
          const imageUrls = data._imageUrls?.length
            ? data._imageUrls.slice(0, 12)
            : data.thumbnailUrl
              ? [data.thumbnailUrl]
              : [];
          delete data._imageUrls;
          if (dup) {
            delete data.sourceId;
            delete data.externalId;
            delete data.originalUrl;
            await externalRepository.updateListing(dup.id, data, imageUrls);
          } else {
            await externalRepository.createListing(data, imageUrls);
          }
          stats.addedCount += 1;
        } catch (e) {
          stats.rejectedCount += 1;
          await externalRepository.addFetchEvent(
            fetchRow.id,
            'warn',
            `Rejected ${cand.url}: ${e.message}`,
          );
        }
      }

      await externalRepository.updateFetch(fetchRow.id, {
        status: stats.addedCount > 0 ? 'SUCCESS' : 'PARTIAL',
        finishedAt: new Date(),
        ...stats,
      });
      await externalRepository.addFetchEvent(
        fetchRow.id,
        'info',
        `Done: added ${stats.addedCount}, duplicates ${stats.duplicateCount}`,
      );
    } catch (e) {
      await externalRepository.updateFetch(fetchRow.id, {
        status: 'FAILED',
        finishedAt: new Date(),
        lastError: e.message,
        ...stats,
      });
      await externalRepository.addFetchEvent(fetchRow.id, 'error', e.message);
      throw e;
    }

    return externalRepository.listFetches({ page: 1, limit: 1 }).then((r) => r.items[0]);
  },

  async expireStale() {
    const global = await externalRepository.getGlobalConfig();
    const ttl = global?.listingTtlDays ?? 30;
    const cutoff = new Date();
    const count = await externalRepository.expireStaleListings(cutoff);
    return { expiredCount: count, ttlDays: ttl };
  },

  async listFetchHistory(query) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(query.limit) || 20));
    return externalRepository.listFetches({ page, limit });
  },

  /** Re-fetch page metadata (titles + gallery) for active listings; requires OG fetch enabled globally. */
  async repairActiveListingsMetadata() {
    const global = await externalRepository.getGlobalConfig();
    if (!global?.ogMetadataFetchEnabled) {
      throw new ValidationError('Enable Open Graph metadata fetch in external settings first');
    }
    const { items } = await externalRepository.listAdminListings({
      status: 'ACTIVE',
      page: 1,
      limit: 500,
    });
    let updated = 0;
    for (const row of items) {
      try {
        await this.refreshListingMetadata(row.id);
        updated += 1;
      } catch {
        /* skip individual failures (e.g. Cloudflare) */
      }
    }
    return { processed: items.length, updated };
  },
};
