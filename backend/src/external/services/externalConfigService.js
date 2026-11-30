import { CATEGORIES } from '../../constants/categoryTaxonomy.js';
import { NotFoundError, ValidationError } from '../../utils/AppError.js';
import { externalRepository } from '../repositories/externalRepository.js';
import { mapExternalListing, mapExternalListingPublic } from '../utils/mapExternalListing.js';

function parseJsonArray(value, fallback = []) {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : fallback;
    } catch {
      return fallback;
    }
  }
  return fallback;
}

export const externalConfigService = {
  async getPublicConfig(categoryId) {
    const global = await externalRepository.getGlobalConfig();
    if (!global?.externalEnabledGlobally) {
      return {
        globalEnabled: false,
        categoryEnabled: false,
        displayMode: 'OWN_ONLY',
        maxListings: global?.defaultMaxListings ?? 5,
        browseLinks: [],
      };
    }

    const cat = categoryId
      ? await externalRepository.getCategoryConfig(categoryId)
      : null;
    const categoryEnabled = !!cat?.enabled;
    const displayMode =
      cat?.displayMode || global.defaultDisplayMode || 'BOTH';
    const maxListings = cat?.maxListings ?? global.defaultMaxListings ?? 5;

    let browseLinks = [];
    if (categoryId && categoryEnabled) {
      const mappings = await externalRepository.listMappings(categoryId);
      browseLinks = mappings
        .filter((m) => m.searchUrlTemplate)
        .map((m) => ({
          sourceId: m.sourceId,
          sourceName: m.source?.name ?? m.sourceId,
          url: m.searchUrlTemplate,
        }));
    }

    return {
      globalEnabled: true,
      categoryEnabled,
      displayMode,
      maxListings,
      browseLinks,
    };
  },

  async getAdminBundle() {
    const [global, sources, categoryConfigs, mappings] = await Promise.all([
      externalRepository.getGlobalConfig(),
      externalRepository.listSources(),
      externalRepository.listCategoryConfigs(),
      externalRepository.listMappings(),
    ]);

    const configByCategory = Object.fromEntries(
      categoryConfigs.map((c) => [c.categoryId, c]),
    );

    const categories = CATEGORIES.map((cat) => {
      const cfg = configByCategory[cat.id];
      return {
        categoryId: cat.id,
        label: cat.label,
        enabled: cfg?.enabled ?? false,
        maxListings: cfg?.maxListings ?? global?.defaultMaxListings ?? 5,
        displayMode: cfg?.displayMode ?? null,
        enabledSourceIds: parseJsonArray(cfg?.enabledSourceIds, ['manual', 'facebook_marketplace']),
        sourcePriority: parseJsonArray(cfg?.sourcePriority, ['manual', 'facebook_marketplace']),
      };
    });

    return {
      global: global || {
        externalEnabledGlobally: false,
        defaultMaxListings: 5,
        defaultDisplayMode: 'BOTH',
        listingTtlDays: 30,
        ogMetadataFetchEnabled: false,
      },
      sources,
      categories,
      mappings: mappings.map((m) => ({
        id: m.id,
        categoryId: m.categoryId,
        sourceId: m.sourceId,
        sourceName: m.source?.name,
        externalPathOrSlug: m.externalPathOrSlug,
        searchKeywords: m.searchKeywords,
        searchUrlTemplate: m.searchUrlTemplate,
      })),
    };
  },

  async updateGlobal(body) {
    const allowed = {};
    if (body.externalEnabledGlobally !== undefined) {
      allowed.externalEnabledGlobally = !!body.externalEnabledGlobally;
    }
    if (body.defaultMaxListings !== undefined) {
      allowed.defaultMaxListings = Math.min(50, Math.max(1, Number(body.defaultMaxListings) || 5));
    }
    if (body.defaultDisplayMode) allowed.defaultDisplayMode = body.defaultDisplayMode;
    if (body.listingTtlDays !== undefined) {
      allowed.listingTtlDays = Math.min(365, Math.max(1, Number(body.listingTtlDays) || 30));
    }
    if (body.ogMetadataFetchEnabled !== undefined) {
      allowed.ogMetadataFetchEnabled = !!body.ogMetadataFetchEnabled;
    }
    return externalRepository.upsertGlobalConfig(allowed);
  },

  async updateCategory(categoryId, body) {
    if (!CATEGORIES.some((c) => c.id === categoryId)) {
      throw new NotFoundError('Unknown category');
    }
    const data = {};
    if (body.enabled !== undefined) data.enabled = !!body.enabled;
    if (body.maxListings !== undefined) {
      data.maxListings = Math.min(50, Math.max(1, Number(body.maxListings) || 5));
    }
    if (body.displayMode !== undefined) {
      data.displayMode = body.displayMode === null ? null : body.displayMode;
    }
    if (body.enabledSourceIds !== undefined) {
      data.enabledSourceIds = body.enabledSourceIds;
    }
    if (body.sourcePriority !== undefined) {
      data.sourcePriority = body.sourcePriority;
    }
    return externalRepository.upsertCategoryConfig(categoryId, data);
  },

  async updateMapping(categoryId, sourceId, body) {
    if (!CATEGORIES.some((c) => c.id === categoryId)) {
      throw new ValidationError('Unknown category');
    }
    return externalRepository.upsertMapping(categoryId, sourceId, {
      externalPathOrSlug: body.externalPathOrSlug ?? '',
      searchKeywords: body.searchKeywords ?? '',
      searchUrlTemplate: body.searchUrlTemplate ?? '',
    });
  },

  async updateSource(sourceId, body) {
    if (body.enabled !== undefined) {
      return externalRepository.updateSource(sourceId, { enabled: !!body.enabled });
    }
    throw new ValidationError('Nothing to update');
  },

  async resolveEffectiveLimits(categoryId) {
    const global = await externalRepository.getGlobalConfig();
    const cat = await externalRepository.getCategoryConfig(categoryId);
    return {
      globalEnabled: !!global?.externalEnabledGlobally,
      categoryEnabled: !!cat?.enabled,
      maxListings: cat?.maxListings ?? global?.defaultMaxListings ?? 5,
      displayMode: cat?.displayMode || global?.defaultDisplayMode || 'BOTH',
      ttlDays: global?.listingTtlDays ?? 30,
      ogEnabled: !!global?.ogMetadataFetchEnabled,
    };
  },
};

export const externalListingService = {
  async listPublic(query) {
    const categoryId = query.categoryId || null;
    const limits = categoryId
      ? await externalConfigService.resolveEffectiveLimits(categoryId)
      : null;

    if (limits && (!limits.globalEnabled || !limits.categoryEnabled)) {
      return {
        items: [],
        pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
        config: await externalConfigService.getPublicConfig(categoryId),
      };
    }

    const page = Math.max(1, Number(query.page) || 1);
    const maxLimit = limits?.maxListings ?? 20;
    const limit = Math.min(maxLimit, Math.max(1, Number(query.limit) || 5));
    const { items, total } = await externalRepository.listActivePublic({
      categoryId,
      city: query.city || null,
      page,
      limit,
    });

    return {
      items: items.map(mapExternalListingPublic),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 0,
      },
      config: await externalConfigService.getPublicConfig(categoryId),
    };
  },

  async listAdmin(query) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const { items, total } = await externalRepository.listAdminListings({
      categoryId: query.categoryId || null,
      status: query.status || null,
      page,
      limit,
    });
    return {
      items: items.map(mapExternalListing),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  },

  async getById(id) {
    const row = await externalRepository.findListingById(id);
    if (!row) throw new NotFoundError('External listing not found');
    return mapExternalListing(row);
  },

  async getPublicById(id) {
    const row = await externalRepository.findListingById(id);
    if (!row || row.status !== 'ACTIVE') {
      throw new NotFoundError('External listing not found');
    }
    return mapExternalListingPublic(row);
  },
};
