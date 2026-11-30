import { Router } from 'express';
import { externalListingController } from '../controllers/externalListingController.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { listPublicExternalValidator, listingIdParamValidator } from '../validators/externalListingValidators.js';

const router = Router();

router.get(
  '/config',
  listPublicExternalValidator,
  validate,
  asyncHandler(externalListingController.getPublicConfig),
);

router.get(
  '/',
  listPublicExternalValidator,
  validate,
  asyncHandler(externalListingController.listPublic),
);

router.get(
  '/:id',
  listingIdParamValidator,
  validate,
  asyncHandler(externalListingController.getPublicById),
);

export default router;
