import { body, param, query } from 'express-validator';

export const searchListingsValidator = [
  query('q')
    .trim()
    .notEmpty()
    .withMessage('Search query is required')
    .isLength({ min: 3, max: 100 })
    .withMessage('Search query must be between 3 and 100 characters'),
  query('limit').optional().isInt({ min: 1, max: 10 }),
];

export const listListingsValidator = [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 120 }),
  query('status').optional().isIn(['pending', 'approved', 'rejected', 'active', 'PENDING', 'APPROVED', 'REJECTED', 'ACTIVE']),
  query('ownerId').optional().isUUID(),
  query('search').optional().isString(),
];

export const listingIdValidator = [
  param('id').isUUID().withMessage('Invalid listing id'),
];

export const createListingValidator = [
  body('title').trim().notEmpty().withMessage('Title is required'),
  body('priceCents').optional().isInt({ min: 0 }),
  body('currency').optional().isString(),
];

export const updateListingValidator = [
  param('id').isUUID(),
  body('title').optional().trim().notEmpty(),
  body('priceCents').optional().isInt({ min: 0 }),
];

export const claimTokenValidator = [
  param('token')
    .trim()
    .isLength({ min: 32, max: 128 })
    .withMessage('Invalid claim token')
    .matches(/^[a-fA-F0-9]+$/)
    .withMessage('Invalid claim token'),
];

export const claimListingValidator = [
  ...claimTokenValidator,
  body('phone').trim().notEmpty().withMessage('Phone is required'),
  body('password')
    .isString()
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters.'),
  body('title').optional().trim().notEmpty(),
  body('priceCents').optional().isInt({ min: 0 }),
  body('description').optional().isString(),
  body('category').optional().isString(),
  body('city').optional().isString(),
  body('currency').optional().isString(),
];
