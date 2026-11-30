import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../../config/env.js';
import { storageService } from '../../services/storageService.js';
import { facebookImageDedupeKey } from '../services/facebookGalleryService.js';

function userAgentForImage(url) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (
      host.includes('facebook.com') ||
      host.includes('fbsbx.com') ||
      host.includes('fbcdn.net')
    ) {
      return 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)';
    }
  } catch {
    /* ignore */
  }
  return 'Mozilla/5.0 (compatible; MarketplaceExternalBot/1.0)';
}

function looksLikeImage(buf) {
  if (!buf || buf.length < 12) return false;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return true;
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) return true;
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return true;
  }
  return false;
}

function extFromMimeOrMagic(mime, buf) {
  const m = String(mime || '').toLowerCase();
  if (m.includes('png')) return '.png';
  if (m.includes('webp')) return '.webp';
  if (m.includes('gif')) return '.gif';
  if (m.includes('jpeg') || m.includes('jpg')) return '.jpg';
  if (buf?.[0] === 0x89) return '.png';
  if (buf?.[0] === 0x47) return '.gif';
  if (buf?.[0] === 0x52) return '.webp';
  return '.jpg';
}

function isAlreadyLocalUpload(url) {
  const base = String(env.apiBaseUrl || '').replace(/\/$/, '');
  if (!url) return false;
  if (url.startsWith('/uploads/')) return true;
  if (base && url.startsWith(`${base}/uploads/`)) return true;
  return false;
}

function needsMirror(url) {
  if (!url || !/^https?:\/\//i.test(url)) return false;
  if (isAlreadyLocalUpload(url)) return false;
  try {
    const host = new URL(url).hostname.toLowerCase();
    return (
      host.includes('facebook.com') ||
      host.includes('fbsbx.com') ||
      host.includes('fbcdn.net') ||
      host.includes('lookaside')
    );
  } catch {
    return false;
  }
}

/**
 * Download a remote image (Facebook lookaside / CDN need crawler UA) and store under /uploads
 * so browsers can display it. Returns the public URL, or null on failure.
 */
export async function mirrorRemoteImageToUploads(url) {
  if (!url) return null;
  if (isAlreadyLocalUpload(url)) return url;
  if (!/^https?:\/\//i.test(url)) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25_000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': userAgentForImage(url),
        Accept: 'image/*,*/*;q=0.8',
      },
    });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (!looksLikeImage(buf) || buf.length > 15 * 1024 * 1024) return null;

    const uploadRoot = storageService.getUploadRoot();
    const ext = extFromMimeOrMagic(res.headers.get('content-type'), buf);
    const filename = `${uuidv4()}${ext}`;
    fs.writeFileSync(path.join(uploadRoot, filename), buf);
    return `${env.apiBaseUrl}/uploads/${filename}`;
  } catch (err) {
    console.warn('[mirrorRemoteImage] failed', err?.message || err);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Copy an already-downloaded local file into /uploads and return its public URL. */
export function publishLocalFileToUploads(filePath, preferredExt = '.jpg') {
  if (!filePath || !fs.existsSync(filePath)) return null;
  const uploadRoot = storageService.getUploadRoot();
  const ext = path.extname(filePath) || preferredExt;
  const filename = `${uuidv4()}${ext}`;
  fs.copyFileSync(filePath, path.join(uploadRoot, filename));
  return `${env.apiBaseUrl}/uploads/${filename}`;
}

export async function mirrorImageList(urls = []) {
  const out = [];
  const seenKeys = new Set();
  const mirroredByKey = new Map();

  for (const raw of urls) {
    if (!raw) continue;
    const key = facebookImageDedupeKey(raw) || raw;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    if (mirroredByKey.has(key)) {
      out.push(mirroredByKey.get(key));
      continue;
    }

    const mirrored = needsMirror(raw)
      ? (await mirrorRemoteImageToUploads(raw)) || raw
      : isAlreadyLocalUpload(raw)
        ? raw
        : (await mirrorRemoteImageToUploads(raw)) || raw;

    mirroredByKey.set(key, mirrored);
    out.push(mirrored);
    if (out.length >= 12) break;
  }
  return out;
}
