import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDcrDiagnostics } from '../src/auth/dcrDiagnostics.js';

function fakeResponse() {
  const listeners = {};
  return {
    statusCode: 201,
    json(value) { this.body = value; return this; },
    on(event, callback) { listeners[event] = callback; return this; },
    finish() { listeners.finish?.(); },
  };
}

test('registra metadatos DCR sin guardar redirect URI completa ni client_id', () => {
  const lines = [];
  const middleware = createDcrDiagnostics({ logger: line => lines.push(line) });
  const req = {
    method: 'POST',
    body: {
      client_name: 'Claude connector',
      redirect_uris: ['https://claude.example/oauth/callback?private=value'],
      token_endpoint_auth_method: 'secret-value-must-not-log',
      grant_types: ['authorization_code', 'grant-secret-must-not-log'],
      response_types: ['code'],
      client_secret: 'must-not-be-logged',
    },
  };
  const res = fakeResponse();
  let continued = false;

  middleware(req, res, () => { continued = true; });
  res.json({ client_id: 'secret-client-id' });
  res.finish();

  assert.equal(continued, true);
  const log = JSON.parse(lines[0]);
  assert.equal(log.event, 'oauth.dcr');
  assert.equal(log.status, 201);
  assert.equal(log.result, 'registered');
  assert.equal(log.redirectUris[0].protocol, 'https:');
  assert.equal(log.redirectUris[0].hostname, 'claude.example');
  assert.equal(log.tokenEndpointAuthMethod, 'unsupported');
  assert.deepEqual(log.grantTypes, ['authorization_code', 'unsupported']);
  assert.equal(JSON.stringify(log).includes('/oauth/callback'), false);
  assert.equal(JSON.stringify(log).includes('private=value'), false);
  assert.equal(JSON.stringify(log).includes('secret-client-id'), false);
  assert.equal(JSON.stringify(log).includes('must-not-be-logged'), false);
  assert.equal(JSON.stringify(log).includes('secret-value-must-not-log'), false);
  assert.equal(JSON.stringify(log).includes('grant-secret-must-not-log'), false);
});

test('registra código y descripción de rechazo DCR sin incluir secretos', () => {
  const lines = [];
  const middleware = createDcrDiagnostics({ logger: line => lines.push(line) });
  const req = { method: 'POST', body: { redirect_uris: ['javascript:alert(1)'] } };
  const res = fakeResponse();
  res.statusCode = 400;

  middleware(req, res, () => {});
  res.json({ error: 'invalid_client_metadata', error_description: 'redirect_uris no válido.' });
  res.finish();

  const log = JSON.parse(lines[0]);
  assert.equal(log.status, 400);
  assert.equal(log.oauthError.code, 'invalid_client_metadata');
  assert.match(log.oauthError.description, /redirect_uris/);
});

test('registra intentos DCR aunque el cuerpo JSON no llegue a parsearse', () => {
  const lines = [];
  const middleware = createDcrDiagnostics({ logger: line => lines.push(line) });
  const req = { method: 'POST' };
  const res = fakeResponse();
  res.statusCode = 400;

  middleware(req, res, () => {});
  res.json({ error: 'invalid_json' });
  res.finish();

  const log = JSON.parse(lines[0]);
  assert.equal(log.event, 'oauth.dcr');
  assert.equal(log.status, 400);
  assert.equal(log.oauthError.code, 'invalid_json');
  assert.equal(log.redirectUriCount, 0);
});


import express from 'express';

async function withDcrTestServer(run) {
  const lines = [];
  const app = express();
  app.post(
    '/oauth/register',
    createDcrDiagnostics({ logger: line => lines.push(line) }),
    express.json({ limit: '16kb', type: 'application/json' }),
    (_req, res) => res.status(201).json({ client_id: 'test-client-id' }),
  );
  app.use((err, _req, res, _next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'invalid_json' });
    return res.status(500).json({ error: 'internal_error' });
  });

  const server = await new Promise(resolve => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });

  try {
    const address = server.address();
    await run(`http://127.0.0.1:${address.port}`, lines);
  } finally {
    await new Promise((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
    });
  }
}

test('HTTP real: registra el cuerpo JSON ya procesado por express.json()', async () => {
  await withDcrTestServer(async (baseUrl, lines) => {
    const response = await fetch(`${baseUrl}/oauth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        client_name: 'Claude connector',
        redirect_uris: ['https://claude.example/callback?private=value'],
        grant_types: ['authorization_code'],
        response_types: ['code'],
      }),
    });

    assert.equal(response.status, 201);
    await response.json();
    assert.equal(lines.length, 1);

    const log = JSON.parse(lines[0]);
    assert.equal(log.redirectUriCount, 1);
    assert.equal(log.redirectUris[0].hostname, 'claude.example');
    assert.equal(log.grantTypes[0], 'authorization_code');
    assert.equal(log.responseTypes[0], 'code');
    assert.equal(JSON.stringify(log).includes('/callback'), false);
    assert.equal(JSON.stringify(log).includes('private=value'), false);
    assert.equal(JSON.stringify(log).includes('test-client-id'), false);
  });
});

test('HTTP real: registra el error de JSON malformado sin exponer el cuerpo', async () => {
  await withDcrTestServer(async (baseUrl, lines) => {
    const response = await fetch(`${baseUrl}/oauth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"redirect_uris":',
    });

    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: 'invalid_json' });
    assert.equal(lines.length, 1);

    const log = JSON.parse(lines[0]);
    assert.equal(log.event, 'oauth.dcr');
    assert.equal(log.status, 400);
    assert.equal(log.oauthError.code, 'invalid_json');
    assert.equal(JSON.stringify(log).includes('redirect_uris'), false);
  });
});
