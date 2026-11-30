# External listings — compliance and data sources

This document describes legal and technical constraints for the external listings feature in marketplace-web. **It is not legal advice.** Consult qualified counsel before enabling discovery, metadata fetch, or third-party data providers in production.

## Design principles

- External listings are **not** stored in `listings`, `orders`, `favorites`, or chat.
- The site **does not** present the operator as the seller; UI must link out to the original listing.
- User-facing pages read **cached rows** from `external_listings`; they do not scrape Avito or Facebook on each request.
- **No seller phone/email** is stored in Phase 1.

## Facebook Marketplace

| Approach | Status |
|----------|--------|
| Public API to browse third-party Marketplace listings | **Not available** |
| [Marketplace Partnership Program](https://developers.facebook.com/docs/marketplace/partnerships) | **Outbound only** — upload *your* catalog to Facebook |
| Scraping or unofficial “Marketplace APIs” | **Not implemented** — conflicts with Meta Terms |

The `facebook_marketplace` provider is a **stub**. Admins may configure search/deep-link URL templates only.

## Avito.ma (Morocco)

| Approach | Status |
|----------|--------|
| [developers.avito.ru](https://developers.avito.ru/) | **Russian Avito** — manage the authenticated seller’s own ads; **not** Avito.ma browse API |
| Public Avito.ma partner feed for third-party republication | **Not available** in this project until confirmed in writing with Avito Group |
| Scraping avito.ma | **Not implemented** |

The `avito_ma` provider is a **stub** for future official or licensed integration.

## Permitted Phase 1 acquisition

1. **Manual curation** — admin pastes HTTPS **Facebook Marketplace item** URLs (`/marketplace/item/...`). **Avito.ma URLs are rejected.**
2. **Search-assisted discovery** — Google Programmable Search or Bing Web Search with `site:facebook.com/marketplace` queries; results are **candidate URLs** in `PENDING_REVIEW` until approved (non-item URLs filtered out).
3. **Open Graph fetch** — single GET per URL when `ogMetadataFetchEnabled` is true (global admin). For **Facebook Marketplace**, the backend prefers a **mobile Safari user-agent**: that OG payload often includes price as Arabic dirham text (`د.م.78000`) and location (`in City…`) under the title. The `facebookexternalhit` crawler UA is used as a fallback and frequently omits price.
4. **AI field extraction** — when `OPENAI_API_KEY` is set, `extractExternalListingFromMetadata` normalizes title, description, price (MAD), and location from OG / discovery text. This is **not** a page scraper and must not invent contact details.
5. **Image mirroring** — Facebook CDN / `lookaside` URLs are downloaded server-side and stored under `/uploads` so browsers can display them. Duplicate source photos are deduped by media/photo id (previously the cover image was mirrored twice).
6. **Full Marketplace slider** — when OG only exposes one cover photo, the backend runs headless Chrome (`--dump-dom`) once to collect all “Product photo …” images from the public PDP. Disable with `FACEBOOK_GALLERY_HEADLESS=0`.
7. **Price** — Facebook mobile OG often includes Arabic dirham amounts (`د.م.78000`). When missing, admins can enter MAD price manually.

## Forbidden / out of scope

- Bulk scraping of listing pages, search result pages, or `/api/v1` on Avito.
- Avito.ma acquisition in the current product scope (source disabled).
- Storing or displaying seller contact details without explicit permission.
- Using AI or third-party scrapers to bypass access controls or Terms of Service.

## Images and copyright

- Prefer **hotlinking** to source `thumbnailUrl` with `referrerPolicy="no-referrer"`.
- Do not copy full descriptions or galleries unless your license or partnership allows republication.

## Environment variables

| Variable | Purpose |
|----------|---------|
| `EXTERNAL_GOOGLE_CSE_API_KEY` | Google Custom Search API key for discovery |
| `EXTERNAL_GOOGLE_CSE_CX` | Google CSE search engine ID |
| `EXTERNAL_BING_SEARCH_API_KEY` | Alternative: Bing Web Search v7 |
| `EXTERNAL_LISTING_TTL_DAYS` | Default TTL hint (global config in DB takes precedence) |

Discovery requires at least one search provider configured.

## Operations

- `npm run external:sync -- expire` — mark active listings past `expires_at` as `EXPIRED`
- `npm run external:sync -- repair-metadata` — refresh titles and gallery URLs for active listings (requires OG fetch enabled)
- `npm run external:seed-config` — seed sources and category defaults

## Future integration

When Avito.ma or Meta offers an official feed or partnership:

1. Implement the real adapter in `backend/src/external/providers/`.
2. Update this document with license scope, fields allowed, and retention rules.
3. Enable the source in admin only after legal review.
