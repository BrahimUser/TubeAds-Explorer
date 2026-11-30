import { spawn } from 'child_process';
import fs from 'fs';

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  '/usr/bin/google-chrome-stable',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium-browser',
  '/usr/bin/chromium',
].filter(Boolean);

function findChrome() {
  return (
    CHROME_CANDIDATES.find((p) => {
      try {
        return fs.existsSync(p);
      } catch {
        return false;
      }
    }) || null
  );
}

/** Stable key so size/query variants of the same FB photo collapse to one. */
export function facebookImageDedupeKey(url) {
  try {
    const u = new URL(String(url));
    const mediaId = u.searchParams.get('media_id');
    if (mediaId) return `media:${mediaId}`;
    const base = u.pathname.match(/\/(\d+_\d+_\d+_n)\./i);
    if (base) return `photo:${base[1]}`;
    // lookaside / other
    const leaf = u.pathname.split('/').pop() || u.pathname;
    return `${u.hostname}:${leaf}`;
  } catch {
    return String(url || '');
  }
}

function scoreFacebookImageUrl(url, { fromProductAlt = false } = {}) {
  let score = 0;
  if (fromProductAlt) score += 100; // trusted Marketplace slider photo
  if (/t39\.30808-6|t45\.5328-4|t39\.84726-6/.test(url)) score += 30;
  if (/ctp=s960x960|ctp=s2048|p720x720|stp=dst-jpg_tt6/.test(url)) score += 15;
  if (/p261x260|s261x260/.test(url)) score -= 50; // tiny related thumbs
  if (!fromProductAlt && /t39\.84726-6/.test(url) && /p261x260|s261x260/.test(url)) {
    score -= 80;
  }
  if (/static\.xx\.fbcdn|rsrc\.php|external\./.test(url)) score -= 100;
  return score;
}

function decodeHtmlAttr(value) {
  return String(value || '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function collectFromImgTags(html) {
  const found = [];
  // Match any <img ...> that mentions product photo (EN) / photo du produit (FR)
  const imgRe = /<img\b[^>]*>/gi;
  let m;
  while ((m = imgRe.exec(html))) {
    const tag = m[0];
    const altM = tag.match(/\balt=["']([^"']*)["']/i);
    const alt = altM ? decodeHtmlAttr(altM[1]) : '';
    const isProduct =
      /^Product photo\b/i.test(alt) ||
      /^Photo du produit\b/i.test(alt) ||
      /^صورة المنتج\b/.test(alt);
    if (!isProduct) continue;
    const srcM = tag.match(/\bsrc=["']([^"']+)["']/i);
    if (srcM) found.push({ url: decodeHtmlAttr(srcM[1]), fromProductAlt: true });
  }
  return found;
}

function collectFromCdnUrls(html) {
  const found = [];
  const text = String(html).replace(/\\\//g, '/');
  // Common Marketplace listing photo CDN families (varies by listing type)
  const cdnRe =
    /https:\/\/scontent[^"'\\\s<>]+\/v\/(?:t39\.30808-6|t45\.5328-4|t39\.84726-6)\/\d+_\d+_\d+_n\.(?:jpg|png|webp)[^"'\\\s<>]*/gi;
  let m;
  while ((m = cdnRe.exec(text))) {
    found.push({ url: decodeHtmlAttr(m[0]), fromProductAlt: false });
  }
  return found;
}

/**
 * Extract Marketplace slider photos from a rendered Facebook HTML document.
 */
export function extractFacebookProductImagesFromHtml(html, { max = 12 } = {}) {
  if (!html) return [];
  const text = String(html).replace(/\\\//g, '/');

  const candidates = [
    ...collectFromImgTags(text),
    ...collectFromCdnUrls(text),
  ];

  const bestByKey = new Map();
  for (const item of candidates) {
    const raw = item.url;
    if (!raw || !raw.startsWith('http')) continue;
    const score = scoreFacebookImageUrl(raw, { fromProductAlt: item.fromProductAlt });
    if (score < 40) continue; // require product-alt or strong CDN signal
    const key = facebookImageDedupeKey(raw);
    const prev = bestByKey.get(key);
    if (!prev || score > prev.score) bestByKey.set(key, { url: raw, score });
  }

  // Prefer product-alt matches; if we have any, drop low-scoring non-alt CDN noise
  const ranked = [...bestByKey.values()].sort((a, b) => b.score - a.score);
  const hasTrusted = ranked.some((x) => x.score >= 100);
  const filtered = hasTrusted ? ranked.filter((x) => x.score >= 100) : ranked;

  return filtered.map((x) => x.url).slice(0, max);
}

function runChromeDumpDom(chromePath, url, timeoutMs) {
  return new Promise((resolve, reject) => {
    const args = [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--lang=en-US',
      '--virtual-time-budget=20000',
      `--timeout=${Math.max(8000, timeoutMs - 1000)}`,
      '--dump-dom',
      url,
    ];
    const child = spawn(chromePath, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, LANGUAGE: 'en_US' },
    });
    let stdout = '';
    let stderr = '';
    let settled = false;
    const timer = setTimeout(() => {
      try {
        child.kill('SIGKILL');
      } catch {
        /* ignore */
      }
      if (!settled) {
        settled = true;
        reject(new Error('Chrome dump-dom timed out'));
      }
    }, timeoutMs);

    child.stdout.on('data', (d) => {
      if (stdout.length < 8_000_000) stdout += d.toString('utf8');
    });
    child.stderr.on('data', (d) => {
      if (stderr.length < 4000) stderr += d.toString('utf8');
    });
    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code !== 0 && stdout.length < 10_000) {
        reject(new Error(`Chrome exited ${code}: ${stderr.slice(-400)}`));
        return;
      }
      resolve(stdout);
    });
  });
}

/**
 * Render a Marketplace item page in headless Chrome and collect slider photos.
 * Returns [] when Chrome is unavailable or the page yields nothing useful.
 */
export async function fetchFacebookMarketplaceGallery(url, { timeoutMs = 55000 } = {}) {
  if (process.env.FACEBOOK_GALLERY_HEADLESS === '0') return [];
  const chrome = findChrome();
  if (!chrome) {
    console.warn('[facebookGallery] Chrome not found; skipping full gallery fetch');
    return [];
  }
  try {
    const html = await runChromeDumpDom(chrome, url, timeoutMs);
    const images = extractFacebookProductImagesFromHtml(html);
    if (!images.length) {
      console.warn(
        '[facebookGallery] no slider photos parsed',
        `html=${html.length}b`,
        `productAlt=${(html.match(/Product photo/gi) || []).length}`,
      );
    } else {
      console.info('[facebookGallery] collected', images.length, 'photos for', url);
    }
    return images;
  } catch (err) {
    console.warn('[facebookGallery] failed', err?.message || err);
    return [];
  }
}
