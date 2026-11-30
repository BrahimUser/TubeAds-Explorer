import prisma from '../config/prisma.js';

const authorSelect = {
  id: true,
  displayName: true,
  shopName: true,
  shopLogoUrl: true,
  isPro: true,
};

export const commentRepository = {
  findByListing(listingId, { limit = 50, offset = 0 } = {}) {
    return prisma.listingComment.findMany({
      where: { listingId },
      include: { author: { select: authorSelect } },
      orderBy: { createdAt: 'desc' },
      take: limit,
      skip: offset,
    });
  },

  countByListing(listingId) {
    return prisma.listingComment.count({ where: { listingId } });
  },

  create(data) {
    return prisma.listingComment.create({
      data,
      include: { author: { select: authorSelect } },
    });
  },

  findById(id) {
    return prisma.listingComment.findUnique({
      where: { id },
      include: { author: { select: authorSelect } },
    });
  },

  delete(id) {
    return prisma.listingComment.delete({ where: { id } });
  },
};
