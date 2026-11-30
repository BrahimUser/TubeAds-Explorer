import prisma from '../../config/prisma.js';

const listingInclude = {
  source: true,
  images: { orderBy: { sortOrder: 'asc' } },
};

export const externalRepository = {
  async getGlobalConfig() {
    return prisma.externalGlobalConfig.findUnique({ where: { id: 'default' } });
  },

  async upsertGlobalConfig(data) {
    return prisma.externalGlobalConfig.upsert({
      where: { id: 'default' },
      create: { id: 'default', ...data },
      update: data,
    });
  },

  async listSources() {
    return prisma.externalSource.findMany({ orderBy: { id: 'asc' } });
  },

  async updateSource(id, data) {
    return prisma.externalSource.update({ where: { id }, data });
  },

  async listCategoryConfigs() {
    return prisma.externalCategoryConfig.findMany({ orderBy: { categoryId: 'asc' } });
  },

  async getCategoryConfig(categoryId) {
    return prisma.externalCategoryConfig.findUnique({ where: { categoryId } });
  },

  async upsertCategoryConfig(categoryId, data) {
    return prisma.externalCategoryConfig.upsert({
      where: { categoryId },
      create: { categoryId, ...data },
      update: data,
    });
  },

  async listMappings(categoryId) {
    return prisma.externalCategoryMapping.findMany({
      where: categoryId ? { categoryId } : undefined,
      include: { source: true },
      orderBy: [{ categoryId: 'asc' }, { sourceId: 'asc' }],
    });
  },

  async upsertMapping(categoryId, sourceId, data) {
    return prisma.externalCategoryMapping.upsert({
      where: { categoryId_sourceId: { categoryId, sourceId } },
      create: { categoryId, sourceId, ...data },
      update: data,
    });
  },

  async countOccupiedSlots(categoryId) {
    return prisma.externalListing.count({
      where: {
        categoryId,
        status: { in: ['ACTIVE', 'PENDING_REVIEW'] },
      },
    });
  },

  async findBySourceAndExternalId(sourceId, externalId) {
    return prisma.externalListing.findUnique({
      where: { sourceId_externalId: { sourceId, externalId } },
    });
  },

  async findListingById(id) {
    return prisma.externalListing.findUnique({
      where: { id },
      include: listingInclude,
    });
  },

  async listActivePublic({ categoryId, city, page, limit }) {
    const where = {
      status: 'ACTIVE',
      ...(categoryId ? { categoryId } : {}),
      ...(city ? { location: { contains: city } } : {}),
    };
    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      prisma.externalListing.findMany({
        where,
        include: listingInclude,
        orderBy: { collectedAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.externalListing.count({ where }),
    ]);
    return { items, total };
  },

  async listAdminListings({ categoryId, status, page, limit }) {
    const where = {
      ...(categoryId ? { categoryId } : {}),
      ...(status ? { status } : {}),
    };
    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      prisma.externalListing.findMany({
        where,
        include: listingInclude,
        orderBy: { updatedAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.externalListing.count({ where }),
    ]);
    return { items, total };
  },

  async createListing(data, imageUrls = []) {
    return prisma.$transaction(async (tx) => {
      const listing = await tx.externalListing.create({ data });
      if (imageUrls.length) {
        await tx.externalListingImage.createMany({
          data: imageUrls.map((url, i) => ({
            listingId: listing.id,
            url,
            sortOrder: i,
          })),
        });
      }
      return tx.externalListing.findUnique({
        where: { id: listing.id },
        include: listingInclude,
      });
    });
  },

  async updateListing(id, data, imageUrls) {
    return prisma.$transaction(async (tx) => {
      await tx.externalListing.update({ where: { id }, data });
      if (imageUrls !== undefined) {
        await tx.externalListingImage.deleteMany({ where: { listingId: id } });
        if (imageUrls.length) {
          await tx.externalListingImage.createMany({
            data: imageUrls.map((url, i) => ({
              listingId: id,
              url,
              sortOrder: i,
            })),
          });
        }
      }
      return tx.externalListing.findUnique({
        where: { id },
        include: listingInclude,
      });
    });
  },

  async createFetch(data) {
    return prisma.externalListingFetch.create({ data });
  },

  async updateFetch(id, data) {
    return prisma.externalListingFetch.update({ where: { id }, data });
  },

  async listFetches({ page, limit }) {
    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      prisma.externalListingFetch.findMany({
        orderBy: { startedAt: 'desc' },
        skip,
        take: limit,
        include: {
          source: true,
          events: { orderBy: { createdAt: 'asc' }, take: 50 },
        },
      }),
      prisma.externalListingFetch.count(),
    ]);
    return { items, total };
  },

  async addFetchEvent(fetchId, level, message) {
    return prisma.externalListingFetchEvent.create({
      data: { fetchId, level, message },
    });
  },

  async expireStaleListings(beforeDate) {
    const result = await prisma.externalListing.updateMany({
      where: {
        status: 'ACTIVE',
        expiresAt: { lt: beforeDate },
      },
      data: { status: 'EXPIRED' },
    });
    return result.count;
  },
};
