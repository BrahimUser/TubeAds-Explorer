import { oauthService } from '../services/oauthService.js';
import { success } from '../utils/ApiResponse.js';
import { publicOAuthErrorCode } from '../oauth/oauthErrors.js';

function redirectToFrontend(res, params) {
  return res.redirect(oauthService.frontendCallbackUrl(params));
}

export const oauthController = {
  async providers(_req, res) {
    return success(res, oauthService.listEnabledProviders(), 'OAuth providers');
  },

  async start(req, res) {
    try {
      const url = oauthService.getAuthorizationUrl(req.params.provider);
      return res.redirect(url);
    } catch (err) {
      return redirectToFrontend(res, { error: publicOAuthErrorCode(err) });
    }
  },

  async callback(req, res) {
    try {
      const code = await oauthService.handleCallback({
        provider: req.params.provider,
        code: req.query.code,
        state: req.query.state,
        error: req.query.error,
      });
      return redirectToFrontend(res, { code });
    } catch (err) {
      return redirectToFrontend(res, { error: publicOAuthErrorCode(err) });
    }
  },

  async complete(req, res) {
    const result = await oauthService.completeLogin(req.body.code);
    return success(res, result, 'Login successful');
  },
};
