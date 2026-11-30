import { body, param, query } from 'express-validator';

export const listCommentsValidator = [
  param('id').isUUID().withMessage('Invalid listing id'),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
];

export const createCommentValidator = [
  param('id').isUUID().withMessage('Invalid listing id'),
  body('body')
    .trim()
    .notEmpty()
    .withMessage('Comment cannot be empty')
    .isLength({ max: 2000 })
    .withMessage('Comment must be at most 2000 characters'),
  body('guestName')
    .optional({ nullable: true })
    .trim()
    .isLength({ max: 100 })
    .withMessage('Name must be at most 100 characters'),
  body('guestEmail')
    .optional({ nullable: true })
    .trim()
    .isLength({ max: 255 })
    .withMessage('Email must be at most 255 characters'),
];

export const deleteCommentValidator = [
  param('id').isUUID().withMessage('Invalid listing id'),
  param('commentId').isUUID().withMessage('Invalid comment id'),
];
