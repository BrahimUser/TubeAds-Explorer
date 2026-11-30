import { env } from '../config/env.js';
import { CATEGORIES, categoryLabelById } from '../constants/categoryTaxonomy.js';

const SYSTEM_PROMPT = `You rewrite Moroccan classified ads for a marketplace.
Return ONLY valid JSON with keys: title (string, max 120 chars), description (string, max 800 chars), categoryLabel (one of the allowed English labels).
Keep the price unchanged (do not mention a different price).
Do not invent phone numbers, WhatsApp, emails, or seller identity.
Write clear French (Morocco) unless the source is clearly Arabic-only, then Arabic.
Allowed categoryLabel values: ${CATEGORIES.map((c) => c.label).join(', ')}.`;

/**
 * Enrich listing text via OpenAI. Falls back to original fields if no API key / failure.
 */
export async function enrichListingCopy(external) {
  const fallback = {
    title: String(external.title || 'Sans titre').slice(0, 500),
    description: String(external.description || '').slice(0, 8000),
    categoryLabel: categoryLabelById(external.categoryId) || 'Others',
    usedAi: false,
  };

  const apiKey = env.aiDraft.openaiApiKey;
  if (!apiKey) return fallback;

  const userPayload = {
    title: external.title,
    description: external.description,
    categoryId: external.categoryId,
    priceCents: external.priceCents,
    currency: external.currency || 'MAD',
    location: external.location,
    sourceUrl: external.originalUrl,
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
        temperature: 0.4,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: JSON.stringify(userPayload) },
        ],
      }),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      console.warn('[aiDraft] OpenAI error', res.status, text.slice(0, 200));
      return fallback;
    }

    const data = await res.json();
    const raw = data?.choices?.[0]?.message?.content || '{}';
    const parsed = JSON.parse(raw);
    const allowed = new Set(CATEGORIES.map((c) => c.label));
    let categoryLabel = String(parsed.categoryLabel || fallback.categoryLabel).trim();
    if (!allowed.has(categoryLabel)) {
      categoryLabel = fallback.categoryLabel;
    }

    return {
      title: String(parsed.title || fallback.title).trim().slice(0, 500) || fallback.title,
      description: String(parsed.description || fallback.description).trim().slice(0, 8000),
      categoryLabel,
      usedAi: true,
    };
  } catch (err) {
    console.warn('[aiDraft] enrich failed', err?.message || err);
    return fallback;
  }
}
