import { Router } from 'express';
import { param, query, body } from 'express-validator';
import { aiDraftController } from '../controllers/aiDraftController.js';
import { authenticate } from '../middleware/auth.js';
import { authorize } from '../middleware/role.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { validate } from '../middleware/validate.js';

const router = Router();

router.use(authenticate, authorize('ADMIN'));

router.get(
  '/jobs',
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  validate,
  asyncHandler(aiDraftController.listJobs),
);

router.get(
  '/jobs/:jobId',
  param('jobId').isUUID(),
  validate,
  asyncHandler(aiDraftController.getJob),
);

router.post(
  '/listings/:id/ai-draft',
  param('id').isUUID(),
  body('sync').optional().isBoolean(),
  validate,
  asyncHandler(aiDraftController.enqueue),
);

export default router;
