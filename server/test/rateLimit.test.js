import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRateLimiter } from '../src/security/rateLimit.js';

function fakeRes() {
  return {
    statusCode: 200,
    headers: {},
    set(k, v) { this.headers[k] = v; return this; },
    status(c) { this.statusCode = c; return this; },
    json() { return this; },
  };
}

test('bloquea después del máximo dentro de la ventana', () => {
  const limit = createRateLimiter({ windowMs: 60_000, max: 2 });
  const req = { socket: { remoteAddress: '10.0.0.1' } };
  let passed = 0;
  for (let i = 0; i < 3; i++) {
    const res = fakeRes();
    limit(req, res, () => { passed++; });
    if (i === 2) assert.equal(res.statusCode, 429);
  }
  assert.equal(passed, 2);
});
