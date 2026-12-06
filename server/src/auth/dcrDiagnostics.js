/** Diagnóstico temporal de Dynamic Client Registration. Nunca registra URIs completas, tokens ni secretos. */
function summarizeRedirectUri(value) {
  if (typeof value !== 'string') return { type: typeof value };
  try {
    const uri = new URL(value);
    return {
      protocol: uri.protocol,
      hostname: uri.hostname,
      port: uri.port || null,
      length: value.length,
    };
  } catch {
    return { validUrlSyntax: false, length: value.length };
  }
}

function safeStringArray(value) {
  if (!Array.isArray(value)) return null;
  return value.slice(0, 10).map(item =>
    typeof item === 'string' ? item.slice(0, 64) : typeof item,
  );
}

export function createDcrDiagnostics({ logger = console.info } = {}) {
  return function dcrDiagnostics(req, res, next) {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const redirectUris = Array.isArray(body.redirect_uris) ? body.redirect_uris : [];
    const event = {
      event: 'oauth.dcr',
      method: req.method,
      path: '/oauth/register',
      bodyFields: Object.keys(body).slice(0, 30).sort(),
      redirectUriCount: redirectUris.length,
      redirectUris: redirectUris.slice(0, 5).map(summarizeRedirectUri),
      clientNameLength: typeof body.client_name === 'string' ? body.client_name.length : null,
      applicationType: ['web', 'native'].includes(body.application_type) ? body.application_type : null,
      tokenEndpointAuthMethod: typeof body.token_endpoint_auth_method === 'string'
        ? body.token_endpoint_auth_method.slice(0, 64)
        : null,
      grantTypes: safeStringArray(body.grant_types),
      responseTypes: safeStringArray(body.response_types),
    };

    let oauthError = null;
    const originalJson = res.json;
    res.json = function diagnosticJson(payload) {
      if (payload && typeof payload === 'object') {
        if (typeof payload.error === 'string') {
          oauthError = {
            code: payload.error.slice(0, 80),
            description: typeof payload.error_description === 'string'
              ? payload.error_description.slice(0, 200)
              : null,
          };
        } else {
          event.result = 'registered';
        }
      }
      return originalJson.call(this, payload);
    };

    res.on('finish', () => {
      logger(JSON.stringify({
        ...event,
        status: res.statusCode,
        ...(oauthError ? { oauthError } : {}),
      }));
    });

    next();
  };
}
