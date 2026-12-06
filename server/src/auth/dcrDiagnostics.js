/** Diagnóstico temporal de Dynamic Client Registration. Nunca registra URIs completas, tokens ni secretos. */
const ALLOWED_BODY_FIELDS = new Set([
  'client_name',
  'redirect_uris',
  'application_type',
  'token_endpoint_auth_method',
  'grant_types',
  'response_types',
]);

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

function safeEnum(value, allowed) {
  return typeof value === 'string' ? (allowed.includes(value) ? value : 'unsupported') : null;
}

function safeEnumArray(value, allowed) {
  if (!Array.isArray(value)) return null;
  return value.slice(0, 10).map(item => safeEnum(item, allowed) ?? 'invalid');
}

function summarizeBody(body) {
  const data = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const redirectUris = Array.isArray(data.redirect_uris) ? data.redirect_uris : [];
  const fields = Object.keys(data);
  return {
    bodyFieldCount: fields.length,
    unknownBodyFieldCount: fields.filter(field => !ALLOWED_BODY_FIELDS.has(field)).length,
    redirectUriCount: redirectUris.length,
    redirectUris: redirectUris.slice(0, 5).map(summarizeRedirectUri),
    clientNameLength: typeof data.client_name === 'string' ? data.client_name.length : null,
    applicationType: safeEnum(data.application_type, ['web', 'native']),
    tokenEndpointAuthMethod: safeEnum(data.token_endpoint_auth_method, ['none']),
    grantTypes: safeEnumArray(data.grant_types, ['authorization_code']),
    responseTypes: safeEnumArray(data.response_types, ['code']),
  };
}

export function createDcrDiagnostics({ logger = console.info } = {}) {
  return function dcrDiagnostics(req, res, next) {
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
          req.dcrRegistrationResult = 'registered';
        }
      }
      return originalJson.call(this, payload);
    };

    res.on('finish', () => {
      logger(JSON.stringify({
        event: 'oauth.dcr',
        method: req.method,
        path: '/oauth/register',
        ...summarizeBody(req.body),
        status: res.statusCode,
        ...(req.dcrRegistrationResult ? { result: req.dcrRegistrationResult } : {}),
        ...(oauthError ? { oauthError } : {}),
      }));
    });

    next();
  };
}
