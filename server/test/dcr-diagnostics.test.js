import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createDcrDiagnostics } from '../src/auth/dcrDiagnostics.js';
import { createRateLimiter } from '../src/security/rateLimit.js';

async function withDcrTestServer(run, { rateLimit = createRateLimiter({ max: 60 }) } = {}) {
  const lines = [];
  const app = express();
  app.post(
    '/oauth/register',
    createDcrDiagnostics({ logger: line => lines.push(line) }),
    rateLimit,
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

test('HTTP real: registra metadatos permitidos sin exponer URI, client_id ni campos arbitrarios', async () => {
  await withDcrTestServer(async (baseUrl, lines) => {
    const response = await fetch(`${baseUrl}/oauth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        client_name: 'Claude connector',
        redirect_uris: ['https://claude.example/callback?private=value'],
        grant_types: ['authorization_code'],
        response_types: ['code'],
        scope: 'godot:read godot:write',
        'private-token-secret-value': 'do-not-log',
      }),
    });
    assert.equal(response.status, 201);
    await response.json();
    assert.equal(lines.length, 1);
    const log = JSON.parse(lines[0]);
    assert.equal(log.event, 'oauth.dcr');
    assert.equal(log.status, 201);
    assert.equal(log.redirectUriCount, 1);
    assert.equal(log.redirectUris[0].hostname, 'claude.example');
    assert.equal(log.grantTypesReceived[0], 'authorization_code');
    assert.equal(log.responseTypes[0], 'code');
    assert.equal(log.unknownBodyFieldCount, 1); // Solo el campo arbitrario; scope es metadato reconocido.
    const serialized = JSON.stringify(log);
    for (const secret of ['/callback', 'private=value', 'test-client-id', 'private-token-secret-value', 'do-not-log']) {
      assert.equal(serialized.includes(secret), false);
    }
  });
});

test('HTTP real: registra error JSON malformado sin exponer el cuerpo', async () => {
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
    assert.equal(log.redirectUriCount, 0);
  });
});

test('HTTP real: aplica el límite antes de procesar JSON y registra el 429', async () => {
  await withDcrTestServer(async (baseUrl, lines) => {
    const response = await fetch(`${baseUrl}/oauth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"malformed":',
    });
    assert.equal(response.status, 429);
    assert.deepEqual(await response.json(), { error: 'demasiadas solicitudes' });
    assert.equal(lines.length, 1);
    const log = JSON.parse(lines[0]);
    assert.equal(log.status, 429);
    assert.equal(log.bodyFieldCount, 0);
  }, { rateLimit: createRateLimiter({ max: 0 }) });
});


test('HTTP real: revela grant_types desconocido acotado y redacta texto arbitrario', async () => {
  await withDcrTestServer(async (baseUrl, lines) => {
    const response = await fetch(`${baseUrl}/oauth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        redirect_uris: ['https://claude.example/callback'],
        grant_types: ['authorization_code', 'urn:example:custom_grant'],
        scope: 'godot:read godot:write',
      }),
    });
    assert.equal(response.status, 201);
    await response.json();
    const log = JSON.parse(lines[0]);
    assert.deepEqual(log.grantTypesReceived, ['authorization_code', 'urn:example:custom_grant']);
    assert.equal(log.scopeLength, 'godot:read godot:write'.length);
    assert.equal(log.unknownBodyFieldCount, 0);
  });
});

test('HTTP real: no registra texto libre ni caracteres de control dentro de grant_types', async () => {
  await withDcrTestServer(async (baseUrl, lines) => {
    const response = await fetch(`${baseUrl}/oauth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        redirect_uris: ['https://claude.example/callback'],
        grant_types: ['authorization_code', 'private value\\nsecret'],
      }),
    });
    assert.equal(response.status, 201);
    await response.json();
    const log = JSON.parse(lines[0]);
    assert.deepEqual(log.grantTypesReceived, [
      'authorization_code',
      { value: 'redacted', length: 'private value\\nsecret'.length },
    ]);
    assert.equal(JSON.stringify(log).includes('private value'), false);
    assert.equal(JSON.stringify(log).includes('secret'), false);
  });
});
