/** Diagnóstico temporal de Dynamic Client Registration. Nunca registra URIs completas, tokens ni secretos. */
const ALLOWED_BODY_FIELDS = new Set([
  'client_name',
  'redirect_uris',
  'application_type',
  'token_endpoint_auth_method',
  'grant_types',
  'response_types',
  'scope',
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

// Los valores inesperados se muestran solo si parecen identificadores OAuth acotados.
// Esto permite identificar grant types desconocidos sin registrar texto libre ni controles.
function safeGrantType(value) {
  if (typeof value !== 'string') return { value: 'invalid', type: typeof value };
  if (value.length <= 128 && /^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(value)) return value;
  return { value: 'redacted', length: value.length };
}

function summarizeGrantTypes(value) {
  if (!Array.isArray(value)) return null;
  return value.slice(0, 10).map(safeGrantType);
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
    grantTypesReceived: summarizeGrantTypes(data.grant_types),
    responseTypes: Array.isArray(data.response_types)
      ? data.response_types.slice(0, 10).map(value => safeEnum(value, ['code']) ?? 'invalid')
      : null,
    scopeLength: typeof data.scope === 'string' ? data.scope.length : null,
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
