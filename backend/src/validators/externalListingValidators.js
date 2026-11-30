import { body, param, query } from 'express-validator';

export const listPublicExternalValidator = [
  query('categoryId').optional().isString().trim(),
  query('city').optional().isString().trim(),
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 50 }).toInt(),
];

export const categoryIdParamValidator = [param('categoryId').isString().trim().notEmpty()];

export const sourceIdParamValidator = [param('sourceId').isString().trim().notEmpty()];

export const listingIdParamValidator = [param('id').isUUID()];

export const updateGlobalExternalValidator = [
  body('externalEnabledGlobally').optional().isBoolean(),
  body('defaultMaxListings').optional().isInt({ min: 1, max: 50 }),
  body('defaultDisplayMode').optional().isIn(['OWN_ONLY', 'EXTERNAL_ONLY', 'BOTH']),
  body('listingTtlDays').optional().isInt({ min: 1, max: 365 }),
  body('ogMetadataFetchEnabled').optional().isBoolean(),
];

export const updateCategoryExternalValidator = [
  body('enabled').optional().isBoolean(),
  body('maxListings').optional().isInt({ min: 1, max: 50 }),
  body('displayMode').optional({ nullable: true }).isIn(['OWN_ONLY', 'EXTERNAL_ONLY', 'BOTH', null]),
  body('enabledSourceIds').optional().isArray(),
  body('sourcePriority').optional().isArray(),
];

export const updateMappingValidator = [
  body('externalPathOrSlug').optional().isString(),
  body('searchKeywords').optional().isString(),
  body('searchUrlTemplate').optional().isString(),
];

export const createExternalListingValidator = [
  body('categoryId').isString().trim().notEmpty(),
  body('originalUrl').isString().trim().notEmpty(),
  body('title').optional().isString(),
  body('description').optional().isString(),
  body('priceCents').optional().isInt({ min: 0 }),
  body('location').optional().isString(),
  body('autoApprove').optional().isBoolean(),
];

export const bulkExternalListingValidator = [
  body('categoryId').isString().trim().notEmpty(),
  body('urls').exists(),
  body('autoApprove').optional().isBoolean(),
  body('priceCents').optional({ nullable: true }).isInt({ min: 0 }),
];

export const discoverValidator = [
  body('sourceId').optional().isString(),
  body('cityLabel').optional().isString(),
];

export const listAdminExternalValidator = [
  query('categoryId').optional().isString(),
  query('status').optional().isIn([
    'PENDING_REVIEW',
    'ACTIVE',
    'EXPIRED',
    'REMOVED',
    'UNAVAILABLE',
    'REJECTED',
  ]),
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
];
