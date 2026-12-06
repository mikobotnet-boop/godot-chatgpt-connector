import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { validateRedirectUri, createOAuthService } from '../src/auth/index.js';
import { securityHeaders } from '../src/security/headers.js';

const config = {
  appBaseUrl: 'https://connector.example',
  workosClientId: 'client_test',
  workosApiKey: 'sk_test',
  workosRedirectUri: 'https://connector.example/oauth/callback',
  oauthSigningSecret: '0123456789abcdef0123456789abcdef0123456789abcdef',
};

function response() {
  return {
    statusCode: 200, headers: {}, body: null, location: null, contentType: null,
    set(name, value) { this.headers[name] = value; return this; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
    send(value) { this.body = value; return this; },
    type(value) { this.contentType = value; return this; },
    redirect(status, url) { this.statusCode = status; this.location = url; return this; },
  };
}

test('solo acepta redirect URI HTTPS o loopback sin fragmentos ni credenciales', () => {
  assert.equal(validateRedirectUri('https://client.example/callback'), true);
  assert.equal(validateRedirectUri('http://127.0.0.1:3456/callback'), true);
  assert.equal(validateRedirectUri('http://localhost/callback'), true);
  assert.equal(validateRedirectUri('http://evil.example/callback'), false);
  assert.equal(validateRedirectUri('https://user:pass@client.example/callback'), false);
  assert.equal(validateRedirectUri('https://client.example/callback#fragment'), false);
});

test('el flujo OAuth exige registro, PKCE, autenticación WorkOS y consentimiento antes de emitir tokens', async () => {
  let workosAuthorization;
  const workosClient = {
    userManagement: {
      getAuthorizationUrl(options) {
        workosAuthorization = options;
        return 'https://workos.example/authorize';
      },
      async authenticateWithCode({ code, codeVerifier, clientId }) {
        assert.equal(code, 'workos-code');
        assert.equal(typeof codeVerifier, 'string');
        assert.equal(clientId, config.workosClientId);
        return { user: { id: 'user_123', email: 'miko.bot.net@gmail.com', emailVerified: true } };
      },
    },
  };
  let refreshRecord;
  const refreshTokenStore = {
    async create(record) { refreshRecord = record; },
    async rotate({ tokenHash, nextTokenHash, clientId }) {
      if (!refreshRecord || refreshRecord.tokenHash !== tokenHash || refreshRecord.clientId !== clientId) return { status: 'invalid' };
      const record = { clientId: refreshRecord.clientId, subject: refreshRecord.subject, email: refreshRecord.email, scopes: refreshRecord.scopes, resource: refreshRecord.resource };
      refreshRecord = { ...refreshRecord, tokenHash: nextTokenHash };
      return { status: 'rotated', record };
    },
    async revoke() { refreshRecord = null; },
  };
  const service = createOAuthService({ config, workosClient, refreshTokenStore });

  const registration = response();
  service.registerClient({ body: {
    client_name: 'Test MCP client',
    redirect_uris: ['https://client.example/callback'],
    token_endpoint_auth_method: 'none',
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
  } }, registration);
  assert.equal(registration.statusCode, 201);
  const clientId = registration.body.client_id;

  const verifier = 'v'.repeat(64);
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const authorization = response();
  service.authorize({ query: {
    client_id: clientId,
    redirect_uri: 'https://client.example/callback',
    response_type: 'code',
    resource: 'https://connector.example/mcp',
    code_challenge: challenge,
    code_challenge_method: 'S256',
    scope: 'godot:read godot:write',
    state: 'client-state',
  } }, authorization);
  assert.equal(authorization.statusCode, 302);
  assert.equal(workosAuthorization.provider, 'authkit');
  assert.equal(workosAuthorization.loginHint, 'miko.bot.net@gmail.com');

  const callback = response();
  const upstreamState = workosAuthorization.state;
  await service.callback({ query: { state: upstreamState, code: 'workos-code' } }, callback);
  assert.equal(callback.statusCode, 302);
  assert.match(callback.location, /^\/oauth\/consent\?consent=/);

  const consentId = new URL(callback.location, config.appBaseUrl).searchParams.get('consent');
  const consentPage = response();
  service.consentPage({ query: { consent: consentId } }, consentPage);
  assert.equal(consentPage.statusCode, 200);
  assert.match(consentPage.body, /Test MCP client/);
  assert.match(consentPage.body, /miko\.bot\.net@gmail\.com/);
  assert.equal(consentPage.headers['Referrer-Policy'], 'same-origin');
  assert.equal(
    consentPage.headers['Content-Security-Policy'],
    "default-src 'none'; form-action 'self' https://client.example; base-uri 'none'; frame-ancestors 'none'",
  );

  const consent = response();
  service.consent({ headers: { origin: 'https://connector.example' }, body: { consent: consentId, decision: 'approve' } }, consent);
  assert.equal(consent.statusCode, 302);
  const code = new URL(consent.location).searchParams.get('code');

  const tokenResponse = response();
  await service.token({ body: {
    grant_type: 'authorization_code',
    code,
    client_id: clientId,
    redirect_uri: 'https://client.example/callback',
    code_verifier: verifier,
    resource: 'https://connector.example/mcp',
  } }, tokenResponse);
  assert.equal(tokenResponse.statusCode, 200);
  const authInfo = service.verifyAccessToken(tokenResponse.body.access_token);
  assert.equal(authInfo.subject, 'user_123');
  assert.deepEqual(authInfo.scopes, ['godot:read', 'godot:write']);
  assert.equal(authInfo.resource.href, 'https://connector.example/mcp');
  assert.equal(typeof tokenResponse.body.refresh_token, 'string');
  const firstRefreshToken = tokenResponse.body.refresh_token;
  const refreshed = response();
  await service.token({ body: { grant_type: 'refresh_token', refresh_token: firstRefreshToken, client_id: clientId } }, refreshed);
  assert.equal(refreshed.statusCode, 200);
  assert.notEqual(refreshed.body.refresh_token, firstRefreshToken);
  const replay = response();
  await service.token({ body: { grant_type: 'refresh_token', refresh_token: firstRefreshToken, client_id: clientId } }, replay);
  assert.equal(replay.statusCode, 400);
});

test('no acepta tokens alterados ni client id falsificados', () => {
  const service = createOAuthService({ config, workosClient: { userManagement: {} } });
  assert.equal(service.verifyAccessToken('x.y.z'), null);
  const res = response();
  service.registerClient({ body: { redirect_uris: ['javascript:alert(1)'] } }, res);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.error, 'invalid_client_metadata');
});

test('rechaza cuentas distintas y correos no verificados antes del consentimiento', async () => {
  for (const user of [
    { id: 'user_other', email: 'otra.cuenta@example.com', emailVerified: true },
    { id: 'user_unverified', email: 'miko.bot.net@gmail.com', emailVerified: false },
  ]) {
    let options;
    const service = createOAuthService({
      config,
      workosClient: {
        userManagement: {
          getAuthorizationUrl(value) { options = value; return 'https://workos.example/authorize'; },
          async authenticateWithCode() { return { user }; },
        },
      },
    });
    const registration = response();
    service.registerClient({ body: { redirect_uris: ['https://client.example/callback'] } }, registration);
    const clientId = registration.body.client_id;
    const verifier = 'z'.repeat(64);
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    const authorization = response();
    service.authorize({ query: {
      client_id: clientId,
      redirect_uri: 'https://client.example/callback',
      response_type: 'code',
      resource: 'https://connector.example/mcp',
      code_challenge: challenge,
      code_challenge_method: 'S256',
    } }, authorization);
    const callback = response();
    await service.callback({ query: { state: options.state, code: 'workos-code' } }, callback);
    assert.equal(callback.statusCode, 302);
    const target = new URL(callback.location);
    assert.equal(target.searchParams.get('error'), 'access_denied');
    assert.equal(target.searchParams.has('code'), false);
  }
});

test('la protección de origen solo exceptúa el POST de consentimiento, que valida APP_BASE_URL', () => {
  const makeRes = () => ({
    statusCode: 200, body: null, headers: {},
    set(values) { Object.assign(this.headers, values); return this; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
  });
  let nextCalled = false;
  const consentRes = makeRes();
  securityHeaders({ method: 'POST', path: '/oauth/consent', headers: { origin: 'https://connector.example' }, protocol: 'https', get: () => 'connector.example' }, consentRes, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
  nextCalled = false;
  const blockedRes = makeRes();
  securityHeaders({ method: 'POST', path: '/oauth/token', headers: { origin: 'https://evil.example' }, protocol: 'https', get: () => 'connector.example' }, blockedRes, () => { nextCalled = true; });
  assert.equal(blockedRes.statusCode, 403);
  assert.equal(blockedRes.body.error, 'origen no permitido');
  assert.equal(nextCalled, false);
});

test('consentimiento exige el origen del servidor, permite aprobar/denegar y no reutiliza el nonce', async () => {
  let options;
  const workosClient = {
    userManagement: {
      getAuthorizationUrl(value) { options = value; return 'https://workos.example/authorize'; },
      async authenticateWithCode() { return { user: { id: 'user_123', email: 'miko.bot.net@gmail.com', emailVerified: true } }; },
    },
  };
  const service = createOAuthService({ config, workosClient, refreshTokenStore: { async create() {}, async rotate() { return { status: 'invalid' }; } } });
  const registration = response();
  service.registerClient({ body: { redirect_uris: ['https://client.example/callback'], grant_types: ['authorization_code'] } }, registration);
  const clientId = registration.body.client_id;
  const verifier = 'q'.repeat(64);
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const begin = async () => {
    const authorization = response();
    service.authorize({ query: { client_id: clientId, redirect_uri: 'https://client.example/callback', response_type: 'code', resource: 'https://connector.example/mcp', code_challenge: challenge, code_challenge_method: 'S256' } }, authorization);
    const callback = response();
    await service.callback({ query: { state: options.state, code: 'workos-code' } }, callback);
    return new URL(callback.location, config.appBaseUrl).searchParams.get('consent');
  };

  const approveId = await begin();
  // El origen del redirect_uri del cliente no es el origen del formulario servido por Render.
  const clientOrigin = response();
  service.consent({ headers: { origin: 'https://client.example' }, body: { consent: approveId, decision: 'approve' } }, clientOrigin);
  assert.equal(clientOrigin.statusCode, 403);
  const wrongOrigin = response();
  service.consent({ headers: { origin: 'https://evil.example' }, body: { consent: approveId, decision: 'approve' } }, wrongOrigin);
  assert.equal(wrongOrigin.statusCode, 403);
  const approved = response();
  service.consent({ headers: { origin: 'https://connector.example' }, body: { consent: approveId, decision: 'approve' } }, approved);
  assert.equal(approved.statusCode, 302);
  const replay = response();
  service.consent({ headers: { origin: 'https://connector.example' }, body: { consent: approveId, decision: 'approve' } }, replay);
  assert.equal(replay.statusCode, 400);

  const denyId = await begin();
  const denied = response();
  service.consent({ headers: { origin: 'https://connector.example' }, body: { consent: denyId, decision: 'deny' } }, denied);
  assert.equal(denied.statusCode, 302);
  const deniedUrl = new URL(denied.location);
  assert.equal(deniedUrl.searchParams.get('error'), 'access_denied');

  const missingOriginId = await begin();
  const missingOrigin = response();
  service.consent({ headers: {}, body: { consent: missingOriginId, decision: 'approve' } }, missingOrigin);
  assert.equal(missingOrigin.statusCode, 403);
});
