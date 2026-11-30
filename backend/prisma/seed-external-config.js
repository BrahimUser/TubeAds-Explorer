import { PrismaClient } from '@prisma/client';
import {
  CATEGORIES,
  DEFAULT_AVITO_KEYWORDS,
} from '../src/constants/categoryTaxonomy.js';

const FB_SOURCES = ['manual', 'facebook_marketplace'];

const SOURCES = [
  { id: 'manual', name: 'Manual / curated', enabled: true },
  { id: 'avito_ma', name: 'Avito.ma', enabled: false },
  { id: 'facebook_marketplace', name: 'Facebook Marketplace', enabled: true },
  { id: 'link_only', name: 'Link-out only', enabled: true },
];

/**
 * Idempotent seed for external listings config (sources, global, per-category).
 * Safe to run after migrations without wiping marketplace data.
 * Defaults: Facebook Marketplace only (Avito disabled).
 */
export async function seedExternalConfig(prisma = new PrismaClient()) {
  for (const src of SOURCES) {
    await prisma.externalSource.upsert({
      where: { id: src.id },
      create: { id: src.id, name: src.name, enabled: src.enabled },
      update: { name: src.name, enabled: src.enabled },
    });
  }

  await prisma.externalGlobalConfig.upsert({
    where: { id: 'default' },
    create: {
      id: 'default',
      externalEnabledGlobally: false,
      defaultMaxListings: 5,
      defaultDisplayMode: 'BOTH',
      listingTtlDays: 30,
      ogMetadataFetchEnabled: true,
    },
    update: {},
  });

  for (const cat of CATEGORIES) {
    const keywords = DEFAULT_AVITO_KEYWORDS[cat.id] || cat.label;
    await prisma.externalCategoryConfig.upsert({
      where: { categoryId: cat.id },
      create: {
        categoryId: cat.id,
        enabled: false,
        maxListings: 5,
        displayMode: null,
        enabledSourceIds: FB_SOURCES,
        sourcePriority: FB_SOURCES,
      },
      update: {
        enabledSourceIds: FB_SOURCES,
        sourcePriority: FB_SOURCES,
      },
    });

    await prisma.externalCategoryMapping.upsert({
      where: {
        categoryId_sourceId: { categoryId: cat.id, sourceId: 'facebook_marketplace' },
      },
      create: {
        categoryId: cat.id,
        sourceId: 'facebook_marketplace',
        searchKeywords: keywords,
        searchUrlTemplate: `https://www.facebook.com/marketplace/search/?query=${encodeURIComponent(keywords)}`,
      },
      update: {
        searchKeywords: keywords,
        searchUrlTemplate: `https://www.facebook.com/marketplace/search/?query=${encodeURIComponent(keywords)}`,
      },
    });
  }

  return { sources: SOURCES.length, categories: CATEGORIES.length };
}

const isDirectRun = process.argv[1]?.includes('seed-external-config');

if (isDirectRun) {
  const prisma = new PrismaClient();
  seedExternalConfig(prisma)
    .then((r) => {
      console.log('External config seeded:', r);
    })
    .catch((e) => {
      console.error(e);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}
