import { env } from '../config/env.js';
import {
  CATEGORIES,
  categoryIdFromLabel,
  categoryLabelById,
} from '../constants/categoryTaxonomy.js';
import { parseMadPriceFromText } from '../external/utils/listingPrice.js';

const SYSTEM_PROMPT = `You extract structured product listing fields from Facebook Marketplace ad metadata.
Return ONLY valid JSON with keys:
- title (string, max 120 chars, clean product title, no price, no city trailer)
- description (string, max 800 chars, factual product summary; empty string if unknown)
- priceAmount (number|null, amount in MAD as integer, e.g. 45000; null if unknown)
- currency (string, usually "MAD")
- location (string, city or area in Morocco if present; empty if unknown)
- categoryLabel (one of the allowed English labels)

Rules:
- Prefer facts present in the source text. Do not invent specs, phone numbers, WhatsApp, emails, or seller identity.
- Price formats to recognize: "7 000 DH", "7000 MAD", Facebook UI "MAD7,000" / "MAD7,000MAD7,500" (use the first amount as the current price; the second is often the old/strikethrough price).
- If price appears in the title, put amount in priceAmount and keep title without the price.
- Location examples: "آيت ملول", "Casablanca", "Listed … in CITY".
- Write title/description in clear French (Morocco) unless the source is clearly Arabic-only, then Arabic.
- Allowed categoryLabel values: ${CATEGORIES.map((c) => c.label).join(', ')}.`;

/**
 * Use OpenAI to normalize Facebook Marketplace OG / discovery text into listing fields.
 * Falls back to heuristics when OPENAI_API_KEY is missing or the call fails.
 */
export async function extractExternalListingFromMetadata(input = {}) {
  const fallback = buildFallback(input);
  const apiKey = env.aiDraft.openaiApiKey;
  if (!apiKey) return fallback;

  const userPayload = {
    sourceUrl: input.url || input.originalUrl || '',
    categoryHint: categoryLabelById(input.categoryId) || null,
    title: input.title || '',
    description: input.description || '',
    priceCentsHint: input.priceCents ?? null,
    currencyHint: input.currency || 'MAD',
    locationHint: input.location || '',
    pageMetadata: summarizePageMetadata(input.pageMetadata),
  };

  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: env.aiDraft.model,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: JSON.stringify(userPayload) },
        ],
      }),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      console.warn('[extractExternal] OpenAI error', res.status, text.slice(0, 200));
      return fallback;
    }

    const data = await res.json();
    const raw = data?.choices?.[0]?.message?.content || '{}';
    const parsed = JSON.parse(raw);
    return mergeAiResult(parsed, fallback, input.categoryId);
  } catch (err) {
    console.warn('[extractExternal] failed', err?.message || err);
    return fallback;
  }
}

function summarizePageMetadata(meta) {
  if (!meta || typeof meta !== 'object') return null;
  return {
    title: meta.title || '',
    description: meta.description || '',
    rawOgDescription: meta.rawOgDescription || '',
    priceCents: meta.priceCents ?? null,
    currency: meta.currency || null,
    location: meta.location || '',
    canonicalUrl: meta.canonicalUrl || null,
    fetchLimited: !!meta.fetchLimited,
  };
}

function buildFallback(input = {}) {
  const titleRaw = String(input.title || input.pageMetadata?.title || '').trim();
  const descRaw = String(input.description || input.pageMetadata?.description || '').trim();
  const ogBlob = String(input.pageMetadata?.rawOgDescription || '').trim();
  const blob = `${titleRaw}\n${descRaw}\n${ogBlob}`;
  const parsedPrice =
    (input.priceCents != null && Number(input.priceCents) > 0
      ? { priceCents: Number(input.priceCents), currency: input.currency || 'MAD' }
      : null) ||
    (input.pageMetadata?.priceCents != null && input.pageMetadata.priceCents > 0
      ? {
          priceCents: Number(input.pageMetadata.priceCents),
          currency: input.pageMetadata.currency || 'MAD',
        }
      : null) ||
    parseMadPriceFromText(blob);

  return {
    title: stripPriceTrail(titleRaw).slice(0, 500) || 'Sans titre',
    description: descRaw.slice(0, 8000),
    priceCents: parsedPrice?.priceCents ?? null,
    currency: parsedPrice?.currency || input.currency || 'MAD',
    location: String(input.location || input.pageMetadata?.location || '').trim(),
    categoryId: input.categoryId || null,
    categoryLabel: categoryLabelById(input.categoryId) || 'Others',
    usedAi: false,
  };
}

function mergeAiResult(parsed, fallback, categoryIdHint) {
  const allowed = new Set(CATEGORIES.map((c) => c.label));
  let categoryLabel = String(parsed.categoryLabel || fallback.categoryLabel).trim();
  if (!allowed.has(categoryLabel)) categoryLabel = fallback.categoryLabel;

  const amount = parsed.priceAmount;
  let priceCents = fallback.priceCents;
  if (typeof amount === 'number' && Number.isFinite(amount) && amount > 0) {
    priceCents = Math.round(amount) * 100;
  } else if (amount === null) {
    priceCents = fallback.priceCents;
  }

  const categoryId =
    categoryIdFromLabel(categoryLabel) || categoryIdHint || fallback.categoryId || null;

  return {
    title: String(parsed.title || fallback.title).trim().slice(0, 500) || fallback.title,
    description: String(parsed.description ?? fallback.description).trim().slice(0, 8000),
    priceCents,
    currency: String(parsed.currency || fallback.currency || 'MAD').trim().slice(0, 8) || 'MAD',
    location: String(parsed.location ?? fallback.location).trim().slice(0, 200),
    categoryId,
    categoryLabel,
    usedAi: true,
  };
}

function stripPriceTrail(title) {
  return String(title || '')
    .replace(/\s*[·|•\-–—]\s*\d[\d\s.,\u202f\u00a0]*\s*(?:DH|MAD|Dhs)\b.*/i, '')
    .replace(/\b\d[\d\s.,\u202f\u00a0]*\s*(?:DH|MAD|Dhs)\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
