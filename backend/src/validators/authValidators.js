import { body } from 'express-validator';

export const registerValidator = [
  body('phone').trim().notEmpty().withMessage('Phone is required'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
];

export const loginValidator = [
  body('phone').trim().notEmpty().withMessage('Phone is required'),
  body('password').notEmpty().withMessage('Password is required'),
];

export const refreshValidator = [
  body('refreshToken').notEmpty().withMessage('Refresh token is required'),
];

export const oauthCompleteValidator = [
  body('code').trim().notEmpty().withMessage('OAuth login code is required').isLength({ min: 16, max: 128 }),
];
