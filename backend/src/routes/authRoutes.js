import { Router } from 'express';
import { authController } from '../controllers/authController.js';
import { oauthController } from '../controllers/oauthController.js';
import { authenticate } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { authRateLimit } from '../middleware/rateLimit.js';
import { validate } from '../middleware/validate.js';
import {
  registerValidator,
  loginValidator,
  refreshValidator,
  oauthCompleteValidator,
} from '../validators/authValidators.js';

const router = Router();

router.post('/register', authRateLimit, registerValidator, validate, asyncHandler(authController.register));
router.post('/login', authRateLimit, loginValidator, validate, asyncHandler(authController.login));
router.post('/logout', refreshValidator, validate, asyncHandler(authController.logout));
router.post('/refresh', authRateLimit, refreshValidator, validate, asyncHandler(authController.refresh));
router.get('/me', authenticate, asyncHandler(authController.me));

router.get('/oauth/providers', asyncHandler(oauthController.providers));
router.get('/oauth/:provider', authRateLimit, asyncHandler(oauthController.start));
router.get('/oauth/:provider/callback', authRateLimit, asyncHandler(oauthController.callback));
router.post('/oauth/complete', authRateLimit, oauthCompleteValidator, validate, asyncHandler(oauthController.complete));

export default router;
