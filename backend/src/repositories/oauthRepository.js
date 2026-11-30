import prisma from '../config/prisma.js';

export const oauthRepository = {
  findAccount(provider, providerAccountId) {
    return prisma.oAuthAccount.findUnique({
      where: { provider_providerAccountId: { provider, providerAccountId } },
      include: { user: true },
    });
  },

  createAccount(data, tx = prisma) {
    return tx.oAuthAccount.create({ data });
  },

  findUserByEmail(email) {
    if (!email) return null;
    return prisma.user.findUnique({ where: { email } });
  },

  createLoginCode(data) {
    return prisma.oAuthLoginCode.create({ data });
  },

  findLoginCodeByHash(codeHash) {
    return prisma.oAuthLoginCode.findUnique({
      where: { codeHash },
      include: { user: true },
    });
  },

  deleteLoginCode(id) {
    return prisma.oAuthLoginCode.delete({ where: { id } });
  },

  deleteExpiredLoginCodes(now = new Date()) {
    return prisma.oAuthLoginCode.deleteMany({
      where: { expiresAt: { lt: now } },
    });
  },
};
