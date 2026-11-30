import { Router } from 'express';
import { listingController } from '../controllers/listingController.js';
import { commentController } from '../controllers/commentController.js';
import { authenticate, optionalAuth } from '../middleware/auth.js';
import { authorize } from '../middleware/role.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { commentRateLimit } from '../middleware/rateLimit.js';
import {
  listListingsValidator,
  searchListingsValidator,
  listingIdValidator,
  createListingValidator,
  updateListingValidator,
  claimTokenValidator,
  claimListingValidator,
} from '../validators/listingValidators.js';
import {
  listCommentsValidator,
  createCommentValidator,
  deleteCommentValidator,
} from '../validators/commentValidators.js';

const router = Router();

router.get('/search', searchListingsValidator, validate, asyncHandler(listingController.search));
router.get('/', listListingsValidator, validate, asyncHandler(listingController.list));

router.get(
  '/claim/:token',
  claimTokenValidator,
  validate,
  asyncHandler(listingController.getClaim),
);
router.post(
  '/claim/:token',
  claimListingValidator,
  validate,
  asyncHandler(listingController.submitClaim),
);

router.get(
  '/:id/comments',
  listCommentsValidator,
  validate,
  asyncHandler(commentController.list),
);
router.post(
  '/:id/comments',
  commentRateLimit,
  optionalAuth,
  createCommentValidator,
  validate,
  asyncHandler(commentController.create),
);
router.delete(
  '/:id/comments/:commentId',
  authenticate,
  authorize('ADMIN'),
  deleteCommentValidator,
  validate,
  asyncHandler(commentController.remove),
);

router.get('/:id', listingIdValidator, validate, asyncHandler(listingController.getById));
router.post('/', authenticate, createListingValidator, validate, asyncHandler(listingController.create));
router.put('/:id', authenticate, updateListingValidator, validate, asyncHandler(listingController.update));
router.delete('/:id', authenticate, listingIdValidator, validate, asyncHandler(listingController.remove));
router.post('/:id/approve', authenticate, authorize('ADMIN'), listingIdValidator, validate, asyncHandler(listingController.approve));
router.post('/:id/reject', authenticate, authorize('ADMIN'), listingIdValidator, validate, asyncHandler(listingController.reject));

export default router;
