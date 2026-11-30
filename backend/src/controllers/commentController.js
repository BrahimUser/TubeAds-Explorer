import { commentService } from '../services/commentService.js';
import { success } from '../utils/ApiResponse.js';

export const commentController = {
  async list(req, res) {
    const result = await commentService.list(req.params.id, req.query);
    return success(res, result);
  },

  async create(req, res) {
    const comment = await commentService.create(req.params.id, req.user || null, req.body);
    return success(res, { comment }, 'Comment posted', 201);
  },

  async remove(req, res) {
    await commentService.remove(req.params.id, req.params.commentId, req.user);
    return success(res, {}, 'Comment deleted');
  },
};
