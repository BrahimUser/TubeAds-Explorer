import { resolveListingTitle } from '../utils/listingTitle.js';
import { resolveExternalListingPrice } from '../utils/listingPrice.js';

export function mapExternalListing(row) {
  if (!row) return null;
  const images = row.images?.map((img) => img.url) ?? [];
  const pageImages = row.rawMetadata?.pageMetadata?.imageUrls;
  const mergedImages =
    images.length > 0
      ? images
      : Array.isArray(pageImages) && pageImages.length > 0
        ? pageImages
        : [];
  const { priceCents, currency } = resolveExternalListingPrice(row);
  return {
    id: row.id,
    sourceId: row.sourceId,
    sourceName: row.source?.name ?? row.sourceId,
    externalId: row.externalId,
    categoryId: row.categoryId,
    title: resolveListingTitle({ title: row.title, url: row.originalUrl }),
    description: row.description ?? '',
    priceCents,
    currency,
    location: row.location,
    thumbnailUrl: row.thumbnailUrl || mergedImages[0] || '',
    imageUrls: mergedImages,
    sellerName: row.sellerName,
    originalUrl: row.originalUrl,
    publishedAt: row.publishedAt,
    collectedAt: row.collectedAt,
    expiresAt: row.expiresAt,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function mapExternalListingPublic(row) {
  const mapped = mapExternalListing(row);
  if (!mapped) return null;
  const imageUrls =
    mapped.imageUrls?.length > 0
      ? mapped.imageUrls
      : mapped.thumbnailUrl
        ? [mapped.thumbnailUrl]
        : [];
  return {
    id: mapped.id,
    sourceId: mapped.sourceId,
    sourceName: mapped.sourceName,
    categoryId: mapped.categoryId,
    title: mapped.title,
    description: mapped.description,
    priceCents: mapped.priceCents,
    currency: mapped.currency,
    location: mapped.location,
    thumbnailUrl: mapped.thumbnailUrl,
    imageUrls,
    originalUrl: mapped.originalUrl,
    collectedAt: mapped.collectedAt,
  };
}
