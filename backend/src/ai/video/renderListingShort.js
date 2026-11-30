import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { randomUUID } from 'crypto';
import { ValidationError } from '../../utils/AppError.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TMP_ROOT = path.resolve(__dirname, '../../../tmp/ai-drafts');
const ASSETS_BG = path.resolve(__dirname, '../../../assets/video-bg');

const WIDTH = 1080;
const HEIGHT = 1920;
const DURATION = 30;
const FPS = 30;
const FRAMES = DURATION * FPS;
/** Cap ffmpeg stderr so a spammy failure cannot crash Node. */
const STDERR_CAP = 32_000;
const FFMPEG_TIMEOUT_MS = 120_000;

const PRICE_COLOR = '0xEA580C';
const TEXT_DARK = '0x0F172A';
const TEXT_MUTED = '0x475569';
const CTA_COLOR = '0xFFFFFF';

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function run(cmd, args, { timeoutMs = FFMPEG_TIMEOUT_MS } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    let settled = false;

    const finish = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (err) reject(err);
      else resolve();
    };

    const timer = setTimeout(() => {
      try {
        child.kill('SIGKILL');
      } catch {
        /* ignore */
      }
      finish(new Error(`${cmd} timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    child.stderr?.on('data', (d) => {
      if (stderr.length >= STDERR_CAP) return;
      try {
        const chunk = d.toString();
        const room = STDERR_CAP - stderr.length;
        stderr += chunk.length > room ? chunk.slice(0, room) : chunk;
      } catch {
        /* never let stderr handling crash the process */
      }
    });

    child.on('error', (err) => finish(err));
    child.on('close', (code) => {
      if (code === 0) finish();
      else finish(new Error(`${cmd} exited ${code}: ${stderr.slice(-1200) || 'no stderr'}`));
    });
  });
}

function sanitizeOverlayText(text) {
  return String(text || '')
    .replace(/[\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncate(str, max) {
  const s = sanitizeOverlayText(str);
  if (s.length <= max) return s;
  return `${s.slice(0, Math.max(0, max - 1)).trim()}…`;
}

function wrapLines(str, maxChars, maxLines = 2) {
  const words = sanitizeOverlayText(str).split(' ').filter(Boolean);
  if (!words.length) return [''];

  const lines = [];
  let current = '';
  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    const next = current ? `${current} ${word}` : word;
    if (next.length <= maxChars) {
      current = next;
      continue;
    }
    if (current) lines.push(current);
    if (lines.length >= maxLines - 1) {
      lines.push(truncate(words.slice(i).join(' '), maxChars));
      return lines.slice(0, maxLines);
    }
    current = word;
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

function formatPriceMad(priceCents) {
  if (typeof priceCents !== 'number' || !Number.isFinite(priceCents) || priceCents <= 0) {
    return 'Prix sur demande';
  }
  const amount = Math.round(priceCents / 100);
  return `${amount.toLocaleString('fr-FR')} MAD`;
}

function findFont(bold = false) {
  const boldCandidates = [
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
    '/usr/share/fonts/truetype/freefont/FreeSansBold.ttf',
  ];
  const regularCandidates = [
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf',
    '/usr/share/fonts/truetype/freefont/FreeSans.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
  ];
  const primary = (bold ? boldCandidates : regularCandidates).find((f) => fs.existsSync(f));
  if (primary) return primary;
  return (bold ? regularCandidates : boldCandidates).find((f) => fs.existsSync(f)) || null;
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

function userAgentForImage(url) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (host.includes('facebook.com') || host.includes('fbsbx.com') || host.includes('fbcdn.net')) {
      return 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)';
    }
  } catch {
    /* ignore */
  }
  return 'Mozilla/5.0 (compatible; MarketplaceAiDraft/1.0)';
}

async function downloadImage(url, destPath) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25_000);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': userAgentForImage(url),
        Accept: 'image/*,*/*;q=0.8',
      },
      redirect: 'follow',
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Image download failed (${res.status})`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (!looksLikeImage(buf)) {
      throw new Error('Downloaded file is not a usable image (got HTML or empty body)');
    }
    if (buf.length > 15 * 1024 * 1024) {
      throw new Error('Image too large for video render');
    }
    fs.writeFileSync(destPath, buf);
  } finally {
    clearTimeout(timer);
  }
}

function writeTextFile(workDir, name, text) {
  const filePath = path.join(workDir, name);
  fs.writeFileSync(filePath, sanitizeOverlayText(text), 'utf8');
  return filePath.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, '');
}

/** Smooth alpha ramp: 0 before start, ease to 1 over dur, optional pulse after. */
function alphaFade(start, dur = 0.7, pulse = false) {
  const base = `if(lt(t\\,${start})\\,0\\,if(lt(t\\,${start + dur})\\,(t-${start})/${dur}\\,1))`;
  if (!pulse) return base;
  // Gentle breathing after reveal — draws the eye to price/CTA
  return `if(lt(t\\,${start + dur})\\,${base}\\,0.82+0.18*sin(2*PI*(t-${start + dur})/2.4))`;
}

/**
 * Animated 30s short (1080x1920):
 * Ken Burns product background → card reveal → staggered copy → pulsing price/CTA.
 */
export async function renderListingShort({
  title,
  description,
  priceCents,
  imageUrl,
  jobId,
}) {
  ensureDir(TMP_ROOT);
  const workDir = path.join(TMP_ROOT, jobId || randomUUID());
  ensureDir(workDir);
  ensureDir(ASSETS_BG);

  const outPath = path.join(workDir, 'short.mp4');
  const localImage = path.join(workDir, 'bg.jpg');
  let hasImage = false;

  if (imageUrl) {
    try {
      await downloadImage(imageUrl, localImage);
      hasImage = true;
    } catch (err) {
      console.warn('[renderListingShort] image download skipped:', err?.message || err);
      hasImage = false;
    }
  }

  if (!hasImage) {
    const stock = path.join(ASSETS_BG, 'default.jpg');
    if (fs.existsSync(stock)) {
      fs.copyFileSync(stock, localImage);
      hasImage = true;
    }
  }

  const fontRegular = findFont(false);
  const fontBold = findFont(true) || fontRegular;
  if (!fontRegular) {
    throw new ValidationError(
      'No TrueType font found for video text overlay (install fonts-dejavu-core).',
    );
  }

  const eyebrow = truncate(title, 36);
  const bodySource = (description && String(description).trim()) || title || '';
  const descLines = wrapLines(bodySource, 34, 2);
  while (descLines.length < 2) descLines.push('');
  const priceT = formatPriceMad(priceCents);
  const ctaT = 'Disponible maintenant';

  const eyebrowFile = writeTextFile(workDir, 'eyebrow.txt', eyebrow);
  const desc0File = writeTextFile(workDir, 'desc0.txt', descLines[0]);
  const desc1File = writeTextFile(workDir, 'desc1.txt', descLines[1]);
  const priceFile = writeTextFile(workDir, 'price.txt', priceT);
  const ctaFile = writeTextFile(workDir, 'cta.txt', ctaT);

  const cardW = 860;
  const cardH = 620;
  const cardX = Math.round((WIDTH - cardW) / 2);
  const cardY = Math.round((HEIGHT - cardH) / 2);

  // Timeline (seconds)
  const tHeroTitle = 1.0;
  const tCard = 5.2;
  const tEyebrow = 5.8;
  const tDesc0 = 6.5;
  const tDesc1 = 7.1;
  const tPrice = 8.0;
  const tCta = 10.0;

  // Hero title rides on the full-bleed product before the card appears
  const heroY = HEIGHT - 280;
  const priceY = Math.round(HEIGHT / 2) + 100;
  const ctaY = cardY + cardH - 70;

  const textOverlays = [
    // Early hook on product
    `drawtext=fontfile=${fontBold}:textfile=${eyebrowFile}:fontsize=42:fontcolor=white:borderw=2:bordercolor=black@0.35:x=(w-text_w)/2:y=${heroY}:alpha='${alphaFade(tHeroTitle, 0.9)}':enable='between(t\\,${tHeroTitle}\\,${tCard + 0.4})'`,
    // Card panel (shadow + fill + accent) — appears as a unit
    `drawbox=x=${cardX + 12}:y=${cardY + 16}:w=${cardW}:h=${cardH}:color=black@0.28:t=fill:enable='gte(t\\,${tCard})'`,
    `drawbox=x=${cardX}:y=${cardY}:w=${cardW}:h=${cardH}:color=white@0.95:t=fill:enable='gte(t\\,${tCard})'`,
    `drawbox=x=${cardX}:y=${cardY}:w=${cardW}:h=${cardH}:color=0xE2E8F0@0.95:t=3:enable='gte(t\\,${tCard})'`,
    `drawbox=x=${cardX}:y=${cardY}:w=${cardW}:h=8:color=${PRICE_COLOR}@0.95:t=fill:enable='gte(t\\,${tCard})'`,
    // Staggered copy
    `drawtext=fontfile=${fontRegular}:textfile=${eyebrowFile}:fontsize=28:fontcolor=${TEXT_MUTED}:x=(w-text_w)/2:y=${cardY + 56}:alpha='${alphaFade(tEyebrow, 0.55)}':enable='gte(t\\,${tEyebrow})'`,
    `drawtext=fontfile=${fontRegular}:textfile=${desc0File}:fontsize=36:fontcolor=${TEXT_DARK}:x=(w-text_w)/2:y=${Math.round(HEIGHT / 2) - 56}:alpha='${alphaFade(tDesc0, 0.55)}':enable='gte(t\\,${tDesc0})'`,
    `drawtext=fontfile=${fontRegular}:textfile=${desc1File}:fontsize=36:fontcolor=${TEXT_DARK}:x=(w-text_w)/2:y=${Math.round(HEIGHT / 2) - 8}:alpha='${alphaFade(tDesc1, 0.55)}':enable='gte(t\\,${tDesc1})'`,
    // Price — larger + soft pulse so the offer feels alive
    `drawtext=fontfile=${fontBold}:textfile=${priceFile}:fontsize=72:fontcolor=${PRICE_COLOR}:x=(w-text_w)/2:y=${priceY}:alpha='${alphaFade(tPrice, 0.65, true)}':enable='gte(t\\,${tPrice})'`,
    // CTA pill bar + label
    `drawbox=x=${cardX + 120}:y=${ctaY - 18}:w=${cardW - 240}:h=58:color=${PRICE_COLOR}@0.95:t=fill:enable='gte(t\\,${tCta})'`,
    `drawtext=fontfile=${fontBold}:textfile=${ctaFile}:fontsize=28:fontcolor=${CTA_COLOR}:x=(w-text_w)/2:y=${ctaY - 4}:alpha='${alphaFade(tCta, 0.5, true)}':enable='gte(t\\,${tCta})'`,
    // Global open/close
    `fade=t=in:st=0:d=0.9,fade=t=out:st=28.5:d=1.4`,
  ].join(',');

  const args = ['-y', '-hide_banner', '-loglevel', 'error', '-nostats'];

  if (hasImage) {
    // Smooth Ken Burns without zoompan (zoompan is too slow for 1080x1920×30s).
    // Scale up over time, then center-crop with a gentle upward drift.
    const kenBurns = [
      `scale=${WIDTH}:${HEIGHT}:force_original_aspect_ratio=increase`,
      `scale=w='iw*(1.02+0.14*t/${DURATION})':h='ih*(1.02+0.14*t/${DURATION})':eval=frame`,
      `crop=${WIDTH}:${HEIGHT}:(in_w-${WIDTH})/2:(in_h-${HEIGHT})/2-28*t/${DURATION}`,
      `eq=brightness=-0.06:saturation=0.82:contrast=1.05`,
      `vignette=PI/5`,
      `gblur=sigma=10`,
    ].join(',');

    args.push(
      '-loop',
      '1',
      '-framerate',
      String(FPS),
      '-t',
      String(DURATION),
      '-i',
      localImage,
      '-vf',
      `${kenBurns},${textOverlays}`,
    );
  } else {
    // Animated gradient-like feel via slow brightness pulse on solid slate
    args.push(
      '-f',
      'lavfi',
      '-i',
      `color=c=0x0F172A:s=${WIDTH}x${HEIGHT}:d=${DURATION}:r=${FPS}`,
      '-vf',
      `eq=brightness='-0.05+0.04*sin(2*PI*t/8)':saturation=0.9,${textOverlays}`,
    );
  }

  args.push(
    '-r',
    String(FPS),
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    '-an',
    outPath,
  );

  await run('ffmpeg', args);

  if (!fs.existsSync(outPath)) {
    throw new Error('ffmpeg did not produce output file');
  }

  return { filePath: outPath, mimeType: 'video/mp4', workDir };
}
