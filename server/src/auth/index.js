import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { WorkOS } from '@workos-inc/node';
import { ALLOWED_EMAIL, getWorkosRedirectUri } from '../config.js';

const AUTH_CODE_TTL_MS = 2 * 60 * 1000;
const STATE_TTL_MS = 10 * 60 * 1000;
const ACCESS_TOKEN_TTL_SECONDS = 30 * 60;
const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const ALLOWED_SCOPES = new Set(['godot:read', 'godot:write']);

function b64url(value) {
  return Buffer.from(value).toString('base64url');
}

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

function hmac(value, secret, purpose) {
  return createHmac('sha256', secret).update(purpose).update('\\0').update(value).digest('base64url');
}

function cleanExpired(map, now = Date.now()) {
  for (const [key, entry] of map) {
    if (entry.expiresAt <= now) map.delete(key);
  }
}

export function validateRedirectUri(value) {
  if (typeof value !== 'string' || value.length > 2048 || value.includes('\\') || /[\u0000-\u001f]/.test(value)) return false;
  try {
    const url = new URL(value);
    if (url.username || url.password || url.hash) return false;
    if (url.protocol === 'https:') return true;
    return url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  } catch {
    return false;
  }
}

export function createOAuthService({ config, workosClient, refreshTokenStore } = {}) {
  const workos = workosClient ?? new WorkOS({
    apiKey: config.workosApiKey,
    clientId: config.workosClientId,
  });
  const pendingAuthorizations = new Map();
  const authorizationCodes = new Map();
  const pendingConsents = new Map();

  function createClientId(metadata) {
    const payload = b64url(JSON.stringify({
      v: 1,
      redirect_uris: metadata.redirect_uris,
      client_name: String(metadata.client_name ?? 'MCP client').slice(0, 100),
      application_type: metadata.application_type,
      grant_types: metadata.grant_types,
      iat: Math.floor(Date.now() / 1000),
    }));
    return `${payload}.${hmac(payload, config.oauthSigningSecret, 'client-id')}`;
  }

  function readClientId(clientId) {
    if (typeof clientId !== 'string' || clientId.length > 8192) return null;
    const [payload, signature, extra] = clientId.split('.');
    if (!payload || !signature || extra !== undefined || !safeEqual(signature, hmac(payload, config.oauthSigningSecret, 'client-id'))) return null;
    try {
      const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
      if (data.v !== 1 || !Array.isArray(data.redirect_uris) || !data.redirect_uris.length) return null;
      if (!data.redirect_uris.every(validateRedirectUri)) return null;
      if (data.application_type !== 'web' && data.application_type !== 'native') return null;
      if (data.grant_types !== undefined && (!Array.isArray(data.grant_types) || data.grant_types.some(x => !['authorization_code', 'refresh_token'].includes(x)))) return null;
      data.grant_types ??= ['authorization_code'];
      return data;
    } catch {
      return null;
    }
  }

  function sendOAuthError(res, status, error, description) {
    res.set('Cache-Control', 'no-store').status(status).json({
      error,
      error_description: description,
    });
  }

  function registerClient(req, res) {
    const body = req.body ?? {};
    const redirects = body.redirect_uris;
    if (!Array.isArray(redirects) || redirects.length < 1 || redirects.length > 5 ||
        redirects.some(uri => typeof uri !== 'string' || uri.length > 1024) ||
        redirects.reduce((sum, uri) => sum + (typeof uri === 'string' ? uri.length : 2049), 0) > 3000 ||
        !redirects.every(validateRedirectUri) || new Set(redirects).size !== redirects.length) {
      return sendOAuthError(res, 400, 'invalid_client_metadata', 'redirect_uris debe contener URI HTTPS o loopback válidas y únicas.');
    }
    if (body.token_endpoint_auth_method && body.token_endpoint_auth_method !== 'none') {
      return sendOAuthError(res, 400, 'invalid_client_metadata', 'Solo se admiten clientes públicos con PKCE y sin secreto.');
    }
    if (body.grant_types && (!Array.isArray(body.grant_types) || !body.grant_types.length || body.grant_types.some(x => !['authorization_code', 'refresh_token'].includes(x)) || !body.grant_types.includes('authorization_code') || new Set(body.grant_types).size !== body.grant_types.length)) {
      return sendOAuthError(res, 400, 'invalid_client_metadata', 'Se admiten authorization_code y refresh_token.');
    }
    if (body.response_types && (!Array.isArray(body.response_types) || body.response_types.some(x => x !== 'code'))) {
      return sendOAuthError(res, 400, 'invalid_client_metadata', 'Solo se admite response_type=code.');
    }
    const applicationType = body.application_type ?? (redirects.every(uri => ['localhost', '127.0.0.1', '[::1]'].includes(new URL(uri).hostname)) ? 'native' : 'web');
    if (!['web', 'native'].includes(applicationType)) {
      return sendOAuthError(res, 400, 'invalid_client_metadata', 'application_type debe ser web o native.');
    }
    const grantTypes = body.grant_types ?? ['authorization_code'];
    const clientId = createClientId({ redirect_uris: redirects, client_name: body.client_name, application_type: applicationType, grant_types: grantTypes });
    res.set('Cache-Control', 'no-store').status(201).json({
      client_id: clientId,
      client_id_issued_at: Math.floor(Date.now() / 1000),
      client_name: String(body.client_name ?? 'MCP client').slice(0, 100),
      application_type: applicationType,
      redirect_uris: redirects,
      grant_types: grantTypes,
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    });
  }

  function authorize(req, res) {
    cleanExpired(pendingAuthorizations);
    const q = req.query ?? {};
    const client = readClientId(q.client_id);
    const redirectUri = q.redirect_uri;
    const resource = q.resource;
    const challenge = q.code_challenge;
    const state = q.state;
    const scopes = String(q.scope ?? 'godot:read godot:write').split(/\s+/).filter(Boolean);
    if (!client || !client.redirect_uris.includes(redirectUri) || q.response_type !== 'code') {
      return sendOAuthError(res, 400, 'invalid_request', 'Cliente, redirect_uri o response_type no válido.');
    }
    if (resource !== `${config.appBaseUrl}/mcp`) {
      return sendOAuthError(res, 400, 'invalid_target', 'El parámetro resource debe identificar exactamente este servidor MCP.');
    }
    if (typeof challenge !== 'string' || !/^[A-Za-z0-9_-]{43,128}$/.test(challenge) || q.code_challenge_method !== 'S256') {
      return sendOAuthError(res, 400, 'invalid_request', 'PKCE S256 es obligatorio.');
    }
    if (state !== undefined && (typeof state !== 'string' || state.length > 512)) {
      return sendOAuthError(res, 400, 'invalid_request', 'state no válido.');
    }
    if (!scopes.length || scopes.some(scope => !ALLOWED_SCOPES.has(scope)) || new Set(scopes).size !== scopes.length) {
      return sendOAuthError(res, 400, 'invalid_scope', 'Scopes no admitidos.');
    }
    if (pendingAuthorizations.size > 5000) cleanExpired(pendingAuthorizations);
    if (pendingAuthorizations.size > 10000) return sendOAuthError(res, 503, 'temporarily_unavailable', 'Demasiadas autorizaciones pendientes.');
    cleanExpired(pendingConsents);
    const upstreamState = randomBytes(32).toString('base64url');
    const codeVerifier = randomBytes(32).toString('base64url');
    const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');
    pendingAuthorizations.set(upstreamState, {
      expiresAt: Date.now() + STATE_TTL_MS,
      clientId: q.client_id,
      redirectUri,
      resource,
      scopes,
      clientState: state,
      codeVerifier,
      codeChallenge,
      clientCodeChallenge: challenge,
    });
    const url = workos.userManagement.getAuthorizationUrl({
      provider: 'authkit',
      clientId: config.workosClientId,
      redirectUri: getWorkosRedirectUri(),
      state: upstreamState,
      loginHint: ALLOWED_EMAIL,
      codeChallenge,
      codeChallengeMethod: 'S256',
    });
    res.set('Cache-Control', 'no-store').redirect(302, url);
  }

  async function callback(req, res) {
    cleanExpired(pendingAuthorizations);
    const state = req.query?.state;
    const code = req.query?.code;
    const pending = typeof state === 'string' ? pendingAuthorizations.get(state) : null;
    if (!pending || pending.expiresAt <= Date.now()) {
      return res.status(400).send('Autorización expirada o inválida.');
    }
    if (typeof code !== 'string' || !code) {
      pendingAuthorizations.delete(state);
      return res.status(400).send('WorkOS no devolvió un código de autorización.');
    }
    pendingAuthorizations.delete(state);
    try {
      const result = await workos.userManagement.authenticateWithCode({
        code,
        codeVerifier: pending.codeVerifier,
        clientId: config.workosClientId,
      });
      const email = String(result.user?.email ?? '').trim().toLowerCase();
      if (email !== ALLOWED_EMAIL || result.user?.emailVerified !== true || typeof result.user?.id !== 'string' || !result.user.id) {
        const target = new URL(pending.redirectUri);
        target.searchParams.set('error', 'access_denied');
        target.searchParams.set('error_description', 'La cuenta no está autorizada.');
        if (pending.clientState !== undefined) target.searchParams.set('state', pending.clientState);
        return res.redirect(302, target.toString());
      }
      cleanExpired(pendingConsents);
      if (pendingConsents.size > 5000) return res.status(503).send('Demasiadas autorizaciones pendientes.');
      const consentId = randomBytes(32).toString('base64url');
      pendingConsents.set(consentId, {
        ...pending,
        expiresAt: Date.now() + 5 * 60 * 1000,
        subject: result.user.id,
        email,
        clientName: readClientId(pending.clientId)?.client_name ?? 'MCP client',
      });
      return res.set('Cache-Control', 'no-store').redirect(302, `/oauth/consent?consent=${encodeURIComponent(consentId)}`);
    } catch {
      return res.status(502).send('No se pudo completar la autenticación con WorkOS.');
    }
  }

  function consentPage(req, res) {
    cleanExpired(pendingConsents);
    const id = req.query?.consent;
    const entry = typeof id === 'string' ? pendingConsents.get(id) : null;
    if (!entry) return res.status(400).send('La solicitud de autorización expiró.');
    const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[char]);
    const scopes = entry.scopes.map(escapeHtml).join(', ');
    const html = `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Autorizar conector Godot</title><body><main><h1>Autorizar acceso</h1><p>La cuenta autenticada es <strong>${escapeHtml(entry.email)}</strong>.</p><p>Cliente: <strong>${escapeHtml(entry.clientName)}</strong></p><p>Dirección de retorno: <code>${escapeHtml(entry.redirectUri)}</code></p><p>Permisos solicitados: <strong>${scopes}</strong></p><p>Las operaciones de escritura seguirán requiriendo aprobación dentro de Godot.</p><form method="post" action="/oauth/consent"><input type="hidden" name="consent" value="${escapeHtml(id)}"><button name="decision" value="approve" type="submit">Autorizar</button> <button name="decision" value="deny" type="submit">Denegar</button></form></main></body></html>`;
    // El formulario se publica en este servidor, pero el POST termina con un
    // 302 hacia el redirect_uri registrado del cliente. Autorizar solo el origen
    // de ese redirect_uri en form-action permite completar ese retorno sin abrir
    // la política a destinos no registrados.
    const redirectOrigin = new URL(entry.redirectUri).origin;
    const contentSecurityPolicy = `default-src 'none'; form-action 'self' ${redirectOrigin}; base-uri 'none'; frame-ancestors 'none'`;
    return res.set('Content-Security-Policy', contentSecurityPolicy)
      .set('Referrer-Policy', 'same-origin')
      .set('Cache-Control', 'no-store').type('html').send(html);
  }

  function consent(req, res) {
    cleanExpired(pendingConsents);
    const id = req.body?.consent;
    const entry = typeof id === 'string' ? pendingConsents.get(id) : null;
    if (!entry || entry.expiresAt <= Date.now()) return res.status(400).send('La solicitud de autorización expiró.');
    const requestOrigin = req.headers?.origin;
    let serverOrigin;
    try { serverOrigin = new URL(config.appBaseUrl).origin; } catch { return res.status(500).send('El origen del servidor no está configurado correctamente.'); }
    // El formulario se sirve desde este servidor: validar Origin contra APP_BASE_URL,
    // no contra redirect_uri, que pertenece al cliente MCP y solo se usa al devolver el código.
    if (typeof requestOrigin !== 'string' || requestOrigin === 'null' || requestOrigin !== serverOrigin) {
      return res.status(403).send('Origen no autorizado para este consentimiento.');
    }
    // No consumir el nonce hasta validar el origen; después sigue siendo de un solo uso.
    pendingConsents.delete(id);
    const target = new URL(entry.redirectUri);
    if (req.body?.decision !== 'approve') {
      target.searchParams.set('error', 'access_denied');
      target.searchParams.set('error_description', 'El usuario denegó la autorización.');
      if (entry.clientState !== undefined) target.searchParams.set('state', entry.clientState);
      return res.set('Cache-Control', 'no-store').redirect(302, target.toString());
    }
    cleanExpired(authorizationCodes);
    if (authorizationCodes.size > 10000) return res.status(503).send('Demasiados códigos de autorización pendientes.');
    const localCode = randomBytes(32).toString('base64url');
    authorizationCodes.set(localCode, {
      expiresAt: Date.now() + AUTH_CODE_TTL_MS,
      clientId: entry.clientId,
      redirectUri: entry.redirectUri,
      resource: entry.resource,
      scopes: entry.scopes,
      codeChallenge: entry.clientCodeChallenge,
      subject: entry.subject,
      email: entry.email,
    });
    target.searchParams.set('code', localCode);
    if (entry.clientState !== undefined) target.searchParams.set('state', entry.clientState);
    return res.set('Cache-Control', 'no-store').redirect(302, target.toString());
  }

  function signAccessToken(payload) {
    const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const body = b64url(JSON.stringify(payload));
    const input = `${header}.${body}`;
    return `${input}.${hmac(input, config.oauthSigningSecret, 'access-token')}`;
  }

  function verifyAccessToken(token) {
    if (typeof token !== 'string' || token.length > 8192) return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, signature] = parts;
    const input = `${header}.${body}`;
    if (!safeEqual(signature, hmac(input, config.oauthSigningSecret, 'access-token'))) return null;
    try {
      const head = JSON.parse(Buffer.from(header, 'base64url').toString('utf8'));
      const claims = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
      const now = Math.floor(Date.now() / 1000);
      if (head.alg !== 'HS256' || head.typ !== 'JWT' ||
          claims.iss !== config.appBaseUrl || claims.aud !== `${config.appBaseUrl}/mcp` ||
          typeof claims.exp !== 'number' || claims.exp <= now ||
          typeof claims.iat !== 'number' || claims.iat > now + 60 || claims.exp - claims.iat > ACCESS_TOKEN_TTL_SECONDS ||
          typeof claims.sub !== 'string' || claims.email !== ALLOWED_EMAIL || claims.email_verified !== true ||
          typeof claims.client_id !== 'string' || !Array.isArray(claims.scope) ||
          claims.scope.some(scope => !ALLOWED_SCOPES.has(scope))) return null;
      return {
        token,
        clientId: claims.client_id,
        scopes: claims.scope,
        expiresAt: claims.exp,
        resource: new URL(claims.aud),
        subject: claims.sub,
      };
    } catch {
      return null;
    }
  }

  function issueAccessToken(entry) {
    const now = Math.floor(Date.now() / 1000);
    return signAccessToken({
      iss: config.appBaseUrl, sub: entry.subject, aud: entry.resource,
      email: entry.email, email_verified: true, client_id: entry.clientId,
      scope: entry.scopes, iat: now, exp: now + ACCESS_TOKEN_TTL_SECONDS,
      jti: randomBytes(16).toString('hex'),
    });
  }

  function hashRefreshToken(value) {
    return createHash('sha256').update(value).digest('hex');
  }

  async function token(req, res) {
    const body = req.body ?? {};
    if (body.grant_type === 'refresh_token') {
      if (!refreshTokenStore) return sendOAuthError(res, 503, 'temporarily_unavailable', 'Almacenamiento persistente no disponible.');
      const client = readClientId(body.client_id);
      if (!client || typeof body.refresh_token !== 'string' || body.refresh_token.length < 40 || body.refresh_token.length > 256) {
        return sendOAuthError(res, 400, 'invalid_grant', 'Refresh token o cliente no válido.');
      }
      const nextRefreshToken = randomBytes(48).toString('base64url');
      let rotated;
      try {
        rotated = await refreshTokenStore.rotate({
          tokenHash: hashRefreshToken(body.refresh_token),
          nextTokenHash: hashRefreshToken(nextRefreshToken),
          clientId: body.client_id,
          expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
        });
      } catch {
        return sendOAuthError(res, 503, 'temporarily_unavailable', 'No se pudo renovar la sesión.');
      }
      if (rotated.status !== 'rotated') return sendOAuthError(res, 400, 'invalid_grant', 'Refresh token inválido, expirado, revocado o reutilizado.');
      const entry = rotated.record;
      if (body.resource && body.resource !== entry.resource) {
        await refreshTokenStore.revoke(hashRefreshToken(nextRefreshToken), body.client_id).catch(() => {});
        return sendOAuthError(res, 400, 'invalid_target', 'resource no coincide con el recurso autorizado.');
      }
      return res.set('Cache-Control', 'no-store').set('Pragma', 'no-cache').json({
        access_token: issueAccessToken(entry), token_type: 'Bearer',
        expires_in: ACCESS_TOKEN_TTL_SECONDS, refresh_token: nextRefreshToken,
        scope: entry.scopes.join(' '),
      });
    }

    if (body.grant_type !== 'authorization_code') {
      return sendOAuthError(res, 400, 'unsupported_grant_type', 'Solo se admiten authorization_code y refresh_token.');
    }
    const entry = authorizationCodes.get(body.code);
    if (!entry) return sendOAuthError(res, 400, 'invalid_grant', 'Código inválido, expirado o ya utilizado.');
    const client = readClientId(body.client_id);
    if (!client || body.client_id !== entry.clientId || body.redirect_uri !== entry.redirectUri) {
      return sendOAuthError(res, 400, 'invalid_grant', 'Cliente o redirect_uri no coinciden.');
    }
    if (body.resource && body.resource !== entry.resource) return sendOAuthError(res, 400, 'invalid_target', 'resource no coincide con el recurso autorizado.');
    if (typeof body.code_verifier !== 'string' || !/^[A-Za-z0-9._~-]{43,128}$/.test(body.code_verifier)) {
      return sendOAuthError(res, 400, 'invalid_grant', 'code_verifier no válido.');
    }
    const calculated = createHash('sha256').update(body.code_verifier).digest('base64url');
    if (!safeEqual(calculated, entry.codeChallenge)) return sendOAuthError(res, 400, 'invalid_grant', 'La comprobación PKCE ha fallado.');
    if (!refreshTokenStore) return sendOAuthError(res, 503, 'temporarily_unavailable', 'Almacenamiento persistente no disponible.');
    authorizationCodes.delete(body.code);
    let refreshToken;
    if (client.grant_types.includes('refresh_token')) {
      refreshToken = randomBytes(48).toString('base64url');
      try {
        await refreshTokenStore.create({
          tokenHash: hashRefreshToken(refreshToken), familyId: randomBytes(16).toString('hex'),
          clientId: entry.clientId, subject: entry.subject, email: entry.email,
          scopes: entry.scopes, resource: entry.resource,
          expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
        });
      } catch {
        return sendOAuthError(res, 503, 'temporarily_unavailable', 'No se pudo crear la sesión persistente.');
      }
    }
    return res.set('Cache-Control', 'no-store').set('Pragma', 'no-cache').json({
      access_token: issueAccessToken(entry), token_type: 'Bearer',
      expires_in: ACCESS_TOKEN_TTL_SECONDS,
      ...(refreshToken ? { refresh_token: refreshToken } : {}),
      scope: entry.scopes.join(' '),
    });
  }

  return { registerClient, authorize, callback, consentPage, consent, token, verifyAccessToken };
}
