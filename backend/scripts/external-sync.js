#!/usr/bin/env node
/**
 * External listings maintenance CLI.
 *
 * Usage:
 *   node scripts/external-sync.js expire
 *   node scripts/external-sync.js discover <categoryId> [--city "Casablanca"] [--source avito_ma]
 */
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { seedExternalConfig } from '../prisma/seed-external-config.js';
import { externalSyncService } from '../src/external/services/externalSyncService.js';

dotenv.config();

const prisma = new PrismaClient();

async function main() {
  const [command, categoryId, ...rest] = process.argv.slice(2);

  if (command === 'seed-config') {
    const r = await seedExternalConfig(prisma);
    console.log('Seeded external config:', r);
    return;
  }

  if (command === 'expire') {
    const result = await externalSyncService.expireStale();
    console.log('Expired listings:', result);
    return;
  }

  if (command === 'repair-titles') {
    const { resolveListingTitle } = await import('../src/external/utils/listingTitle.js');
    const rows = await prisma.externalListing.findMany();
    let n = 0;
    for (const row of rows) {
      const title = resolveListingTitle({ title: row.title, url: row.originalUrl });
      if (title !== row.title) {
        await prisma.externalListing.update({ where: { id: row.id }, data: { title } });
        n += 1;
      }
    }
    console.log(`Updated titles: ${n}/${rows.length}`);
    return;
  }

  if (command === 'repair-metadata') {
    const result = await externalSyncService.repairActiveListingsMetadata();
    console.log('Repair metadata:', result);
    return;
  }

  if (command === 'discover') {
    if (!categoryId) {
      console.error('Usage: discover <categoryId> [--city Label] [--source avito_ma]');
      process.exit(1);
    }
    let cityLabel = '';
    let sourceId = 'avito_ma';
    for (let i = 0; i < rest.length; i += 1) {
      if (rest[i] === '--city') cityLabel = rest[i + 1] || '';
      if (rest[i] === '--source') sourceId = rest[i + 1] || sourceId;
    }
    const fetch = await externalSyncService.runDiscovery(categoryId, { cityLabel, sourceId });
    console.log(JSON.stringify(fetch, null, 2));
    return;
  }

  console.log(`Unknown command: ${command || '(none)'}`);
  console.log('Commands: expire | discover <categoryId> | seed-config | repair-titles | repair-metadata');
  process.exit(1);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
