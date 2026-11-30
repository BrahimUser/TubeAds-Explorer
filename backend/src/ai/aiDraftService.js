import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import prisma from '../config/prisma.js';
import { env } from '../config/env.js';
import { NotFoundError, ValidationError } from '../utils/AppError.js';
import { listingService } from '../services/listingService.js';
import { youtubeService } from '../services/youtubeService.js';
import { storageService } from '../services/storageService.js';
import { enrichListingCopy } from './enrichListingCopy.js';
import { ensureAiDraftSystemUser, isAiDraftOwnerId, AI_USER_ID } from './ensureAiDraftUser.js';
import { renderListingShort } from './video/renderListingShort.js';
import {
  mirrorImageList,
  publishLocalFileToUploads,
} from '../external/utils/mirrorRemoteImage.js';

function mapLocationToCity(location) {
  const loc = String(location || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
  const map = [
    ['casablanca', 'casablanca'],
    ['rabat', 'rabat'],
    ['fes', 'fes'],
    ['fès', 'fes'],
    ['marrakech', 'marrakech'],
    ['tangier', 'tangier'],
    ['tanger', 'tangier'],
    ['agadir', 'agadir'],
    ['meknes', 'meknes'],
    ['meknès', 'meknes'],
    ['oujda', 'oujda'],
    ['kenitra', 'kenitra'],
    ['kénitra', 'kenitra'],
    ['tetouan', 'tetouan'],
    ['tétouan', 'tetouan'],
    ['sale', 'sale'],
    ['salé', 'sale'],
  ];
  for (const [needle, slug] of map) {
    if (loc.includes(needle)) return slug;
  }
  return 'other';
}

function mapJob(row) {
  if (!row) return null;
  return {
    id: row.id,
    externalListingId: row.externalListingId,
    status: String(row.status || '').toLowerCase(),
    listingId: row.listingId || null,
    error: row.error || null,
    payload: row.payload || null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function setStatus(id, status, extra = {}) {
  return prisma.aiListingJob.update({
    where: { id },
    data: { status, ...extra },
  });
}

async function processJob(jobId) {
  const job = await prisma.aiListingJob.findUnique({ where: { id: jobId } });
  if (!job) throw new NotFoundError('AI draft job not found');

  const external = await prisma.externalListing.findUnique({
    where: { id: job.externalListingId },
    include: { images: { orderBy: { sortOrder: 'asc' } } },
  });
  if (!external) {
    await setStatus(jobId, 'FAILED', { error: 'External listing not found' });
    throw new NotFoundError('External listing not found');
  }

  let workDir = null;
  try {
    await setStatus(jobId, 'ENRICHING');
    const enriched = await enrichListingCopy(external);
    const description = [
      enriched.description,
      '',
      `---`,
      `Source: ${external.originalUrl}`,
      `(AI draft — pending admin review)`,
    ].join('\n');

    await setStatus(jobId, 'RENDERING', {
      payload: {
        title: enriched.title,
        categoryLabel: enriched.categoryLabel,
        usedAi: enriched.usedAi,
      },
    });

    const imageUrl =
      external.thumbnailUrl ||
      external.images?.[0]?.url ||
      '';

    const rendered = await renderListingShort({
      title: enriched.title,
      description: enriched.description,
      priceCents: external.priceCents ?? 0,
      imageUrl,
      jobId,
    });
    workDir = rendered.workDir;

    let youtubeVideoId = '';
    let videoUrl = '';
    let thumbnailUrl = external.thumbnailUrl || imageUrl || '';

    await setStatus(jobId, 'UPLOADING');
    const ytConfigured = Boolean(
      env.youtube.clientId && env.youtube.clientSecret && env.youtube.refreshToken,
    );

    if (ytConfigured) {
      try {
        const uploaded = await youtubeService.uploadFromFile({
          filePath: rendered.filePath,
          mimeType: rendered.mimeType,
          title: enriched.title,
          description,
        });
        youtubeVideoId = uploaded.youtubeVideoId;
        videoUrl = uploaded.videoUrl;
        thumbnailUrl = uploaded.thumbnailUrl || thumbnailUrl;
      } catch (ytErr) {
        console.warn('[aiDraft] YouTube upload failed, using local file', ytErr?.message || ytErr);
      }
    }

    if (!videoUrl) {
      const uploadRoot = storageService.getUploadRoot();
      const filename = `${uuidv4()}.mp4`;
      const dest = path.join(uploadRoot, filename);
      fs.copyFileSync(rendered.filePath, dest);
      videoUrl = `${env.apiBaseUrl}/uploads/${filename}`;
    }

    // Prefer the image ffmpeg already downloaded (Facebook lookaside URLs do not
    // load in browsers). Fall back to mirroring remote URLs into /uploads.
    const localBg = path.join(rendered.workDir, 'bg.jpg');
    const publishedBg = publishLocalFileToUploads(localBg, '.jpg');
    const remoteImages = [
      ...(external.thumbnailUrl ? [external.thumbnailUrl] : []),
      ...(external.images || []).map((i) => i.url),
    ].filter(Boolean);
    const mirroredRemote = await mirrorImageList(remoteImages);
    // Prefer the listing gallery; only fall back to the render background if empty.
    const uniqueImages = (mirroredRemote.length ? mirroredRemote : [publishedBg].filter(Boolean)).slice(
      0,
      12,
    );
    if (!thumbnailUrl || /fbsbx\.com|fbcdn\.net|facebook\.com|lookaside/i.test(thumbnailUrl)) {
      thumbnailUrl = uniqueImages[0] || thumbnailUrl || '';
    }

    const ownerId = await ensureAiDraftSystemUser();

    const listing = await listingService.create(ownerId, {
      title: enriched.title,
      description,
      priceCents: external.priceCents ?? 0,
      currency: external.currency || 'MAD',
      category: enriched.categoryLabel,
      city: mapLocationToCity(external.location),
      youtubeVideoId,
      videoUrl,
      thumbnailUrl: thumbnailUrl || uniqueImages[0] || '',
      imageUrls: uniqueImages,
    });

    await setStatus(jobId, 'CREATED', {
      listingId: listing.id,
      payload: {
        title: enriched.title,
        categoryLabel: enriched.categoryLabel,
        usedAi: enriched.usedAi,
        youtubeVideoId,
        videoSkippedYouTube: !youtubeVideoId,
      },
    });

    return mapJob(await prisma.aiListingJob.findUnique({ where: { id: jobId } }));
  } catch (err) {
    const message = String(err?.message || err).slice(0, 2000);
    await setStatus(jobId, 'FAILED', { error: message }).catch(() => {});
    throw err;
  } finally {
    if (workDir && fs.existsSync(workDir)) {
      try {
        fs.rmSync(workDir, { recursive: true, force: true });
      } catch {
        /* ignore */
      }
    }
  }
}

export const aiDraftService = {
  isAiDraftOwnerId,

  async enqueue(externalListingId, { runAsync = true } = {}) {
    if (!externalListingId) throw new ValidationError('externalListingId is required');
    const external = await prisma.externalListing.findUnique({
      where: { id: externalListingId },
    });
    if (!external) throw new NotFoundError('External listing not found');

    const job = await prisma.aiListingJob.create({
      data: {
        externalListingId,
        status: 'QUEUED',
      },
    });

    if (runAsync) {
      setImmediate(() => {
        processJob(job.id).catch((err) => {
          // Never let async job failures take down the API process.
          console.error('[aiDraft] job failed', job.id, err?.message || err);
        });
      });
      return mapJob(job);
    }

    return processJob(job.id);
  },

  async listJobs({ page = 1, limit = 30 } = {}) {
    const take = Math.min(100, Math.max(1, Number(limit) || 30));
    const skip = (Math.max(1, Number(page) || 1) - 1) * take;
    const [items, total] = await Promise.all([
      prisma.aiListingJob.findMany({
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      prisma.aiListingJob.count(),
    ]);
    return {
      items: items.map(mapJob),
      pagination: {
        page: Math.max(1, Number(page) || 1),
        limit: take,
        total,
        totalPages: Math.ceil(total / take) || 1,
      },
    };
  },

  async getJob(id) {
    const job = await prisma.aiListingJob.findUnique({ where: { id } });
    if (!job) throw new NotFoundError('AI draft job not found');
    return mapJob(job);
  },

  getSystemOwnerId() {
    return AI_USER_ID;
  },
};
