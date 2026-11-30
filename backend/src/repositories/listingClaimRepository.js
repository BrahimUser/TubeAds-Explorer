import prisma from '../config/prisma.js';

export const listingClaimRepository = {
  create({ listingId, tokenHash, expiresAt }) {
    return prisma.listingClaimToken.create({
      data: { listingId, tokenHash, expiresAt },
    });
  },

  findByHash(tokenHash) {
    return prisma.listingClaimToken.findUnique({
      where: { tokenHash },
      include: {
        listing: {
          include: {
            images: { orderBy: { sortOrder: 'asc' } },
            owner: {
              select: {
                id: true,
                displayName: true,
                shopName: true,
                phoneNumber: true,
                isPro: true,
              },
            },
          },
        },
      },
    });
  },

  deleteUnusedForListing(listingId) {
    return prisma.listingClaimToken.deleteMany({
      where: { listingId, usedAt: null },
    });
  },

  markUsed(id) {
    return prisma.listingClaimToken.update({
      where: { id },
      data: { usedAt: new Date() },
    });
  },
};
