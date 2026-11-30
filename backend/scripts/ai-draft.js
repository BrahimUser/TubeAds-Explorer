#!/usr/bin/env node
/**
 * Usage: npm run ai:draft -- --externalId=<uuid> [--sync]
 */
import { aiDraftService } from '../src/ai/aiDraftService.js';

const args = process.argv.slice(2);
const get = (name) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : null;
};
const externalId = get('externalId') || get('id');
const sync = args.includes('--sync');

if (!externalId) {
  console.error('Usage: npm run ai:draft -- --externalId=<uuid> [--sync]');
  process.exit(1);
}

const job = await aiDraftService.enqueue(externalId, { runAsync: !sync });
console.log(JSON.stringify(job, null, 2));
if (job.status === 'failed') process.exitCode = 1;
