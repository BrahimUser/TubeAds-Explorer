import { success } from '../utils/ApiResponse.js';
import {
  externalConfigService,
  externalListingService,
} from '../external/services/externalConfigService.js';
import { externalSyncService } from '../external/services/externalSyncService.js';

export const externalListingController = {
  async listPublic(req, res) {
    const result = await externalListingService.listPublic(req.query);
    return success(res, result);
  },

  async getPublicById(req, res) {
    const listing = await externalListingService.getPublicById(req.params.id);
    return success(res, { listing });
  },

  async getPublicConfig(req, res) {
    const config = await externalConfigService.getPublicConfig(req.query.categoryId || null);
    return success(res, { config });
  },
};

export const externalAdminController = {
  async getConfig(req, res) {
    const bundle = await externalConfigService.getAdminBundle();
    return success(res, bundle);
  },

  async updateGlobal(req, res) {
    const global = await externalConfigService.updateGlobal(req.body);
    return success(res, { global });
  },

  async updateCategory(req, res) {
    const category = await externalConfigService.updateCategory(req.params.categoryId, req.body);
    return success(res, { category });
  },

  async updateMapping(req, res) {
    const mapping = await externalConfigService.updateMapping(
      req.params.categoryId,
      req.params.sourceId,
      req.body,
    );
    return success(res, { mapping });
  },

  async updateSource(req, res) {
    const source = await externalConfigService.updateSource(req.params.sourceId, req.body);
    return success(res, { source });
  },

  async listListings(req, res) {
    const result = await externalListingService.listAdmin(req.query);
    return success(res, result);
  },

  async createListing(req, res) {
    const listing = await externalSyncService.createManualListing(req.body, req.user.id);
    return success(res, { listing }, 'External listing created', 201);
  },

  async bulkCreate(req, res) {
    const result = await externalSyncService.createManualBulk(
      req.body.urls,
      req.body.categoryId,
      req.user.id,
      {
        autoApprove: !!req.body.autoApprove,
        priceCents: req.body.priceCents != null ? Number(req.body.priceCents) : null,
      },
    );
    return success(res, result);
  },

  async updateListing(req, res) {
    const listing = await externalSyncService.updateListing(req.params.id, req.body);
    return success(res, { listing });
  },

  async approve(req, res) {
    const listing = await externalSyncService.approveListing(req.params.id, req.user.id);
    return success(res, { listing });
  },

  async reject(req, res) {
    const listing = await externalSyncService.rejectListing(req.params.id, req.user.id);
    return success(res, { listing });
  },

  async remove(req, res) {
    const listing = await externalSyncService.removeListing(req.params.id);
    return success(res, { listing });
  },

  async refreshMetadata(req, res) {
    const listing = await externalSyncService.refreshListingMetadata(req.params.id);
    return success(res, { listing });
  },

  async discover(req, res) {
    const fetch = await externalSyncService.runDiscovery(req.params.categoryId, req.body);
    return success(res, { fetch });
  },

  async listFetches(req, res) {
    const result = await externalSyncService.listFetchHistory(req.query);
    return success(res, result);
  },
};
