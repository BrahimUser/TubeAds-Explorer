import { aiDraftService } from '../ai/aiDraftService.js';
import { success } from '../utils/ApiResponse.js';

export const aiDraftController = {
  async enqueue(req, res) {
    const externalListingId = req.params.id || req.body?.externalListingId;
    const sync = req.body?.sync === true || req.query?.sync === '1';
    const job = await aiDraftService.enqueue(externalListingId, { runAsync: !sync });
    return success(res, { job }, 'AI draft job queued', 202);
  },

  async listJobs(req, res) {
    const result = await aiDraftService.listJobs(req.query);
    return success(res, result);
  },

  async getJob(req, res) {
    const job = await aiDraftService.getJob(req.params.jobId);
    return success(res, { job });
  },
};
