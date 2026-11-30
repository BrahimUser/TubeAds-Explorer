import { Router } from 'express';
import { externalAdminController } from '../controllers/externalListingController.js';
import { authenticate } from '../middleware/auth.js';
import { authorize } from '../middleware/role.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import {
  bulkExternalListingValidator,
  categoryIdParamValidator,
  createExternalListingValidator,
  discoverValidator,
  listingIdParamValidator,
  listAdminExternalValidator,
  sourceIdParamValidator,
  updateCategoryExternalValidator,
  updateGlobalExternalValidator,
  updateMappingValidator,
} from '../validators/externalListingValidators.js';

const router = Router();

router.use(authenticate, authorize('ADMIN'));

router.get('/config', asyncHandler(externalAdminController.getConfig));
router.patch('/config/global', updateGlobalExternalValidator, validate, asyncHandler(externalAdminController.updateGlobal));

router.patch(
  '/config/categories/:categoryId',
  categoryIdParamValidator,
  updateCategoryExternalValidator,
  validate,
  asyncHandler(externalAdminController.updateCategory),
);

router.patch(
  '/config/mappings/:categoryId/:sourceId',
  categoryIdParamValidator,
  sourceIdParamValidator,
  updateMappingValidator,
  validate,
  asyncHandler(externalAdminController.updateMapping),
);

router.patch(
  '/config/sources/:sourceId',
  sourceIdParamValidator,
  asyncHandler(externalAdminController.updateSource),
);

router.get(
  '/listings',
  listAdminExternalValidator,
  validate,
  asyncHandler(externalAdminController.listListings),
);

router.post(
  '/listings',
  createExternalListingValidator,
  validate,
  asyncHandler(externalAdminController.createListing),
);

router.post(
  '/listings/bulk',
  bulkExternalListingValidator,
  validate,
  asyncHandler(externalAdminController.bulkCreate),
);

router.patch(
  '/listings/:id',
  listingIdParamValidator,
  validate,
  asyncHandler(externalAdminController.updateListing),
);

router.post(
  '/listings/:id/approve',
  listingIdParamValidator,
  validate,
  asyncHandler(externalAdminController.approve),
);

router.post(
  '/listings/:id/reject',
  listingIdParamValidator,
  validate,
  asyncHandler(externalAdminController.reject),
);

router.post(
  '/listings/:id/remove',
  listingIdParamValidator,
  validate,
  asyncHandler(externalAdminController.remove),
);

router.post(
  '/listings/:id/refresh-metadata',
  listingIdParamValidator,
  validate,
  asyncHandler(externalAdminController.refreshMetadata),
);

router.post(
  '/discover/:categoryId',
  categoryIdParamValidator,
  discoverValidator,
  validate,
  asyncHandler(externalAdminController.discover),
);

router.get('/fetches', asyncHandler(externalAdminController.listFetches));

export default router;
