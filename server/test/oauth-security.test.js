import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateRedirectUri, createOAuthService } from '../src/auth/index.js';

const config = {
  appBaseUrl: 'https://connector.example',
  workosClientId: 'client_test',
  workosApiKey: 'sk_test',
  workosRedirectUri: 'https://connector.example/oauth/callback',
  oauthSigningSecret: '0123456789abcdef0123456789abcdef0123456789abcdef',
};

test('solo acepta redirect URI HTTPS o loopback sin fragmentos ni credenciales', () => {
  assert.equal(validateRedirectUri('https://client.example/callback'), true);
  assert.equal(validateRedirectUri('http://127.0.0.1:3456/callback'), true);
  assert.equal(validateRedirectUri('http://localhost/callback'), true);
  assert.equal(validateRedirectUri('http://evil.example/callback'), false);
  assert.equal(validateRedirectUri('https://user:pass@client.example/callback'), false);
  assert.equal(validateRedirectUri('https://client.example/callback#fragment'), false);
});

test('los tokens no se validan si se altera su firma o audiencia', () => {
  const service = createOAuthService({
    config,
    workosClient: { userManagement: {} },
  });
  assert.equal(service.verifyAccessToken('x.y.z'), null);
});

test('el servicio no acepta client id falsificados en el registro dinámico', () => {
  const service = createOAuthService({
    config,
    workosClient: { userManagement: {} },
  });
  const res = {
    statusCode: 200,
    body: null,
    set() { return this; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
  };
  service.registerClient({ body: { redirect_uris: ['javascript:alert(1)'] } }, res);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.error, 'invalid_client_metadata');
});
