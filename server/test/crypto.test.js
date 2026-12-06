import { test } from 'node:test';
import assert from 'node:assert/strict';
import { safeEqual } from '../src/security/crypto.js';

test('safeEqual acepta solo el valor exacto', () => {
  assert.equal(safeEqual('abc123', 'abc123'), true);
  assert.equal(safeEqual('abc123', 'abc124'), false);
  assert.equal(safeEqual('abc', 'abcd'), false);
});

test('safeEqual rechaza valores no string o vacíos', () => {
  assert.equal(safeEqual(undefined, 'x'), false);
  assert.equal(safeEqual('', ''), false);
  assert.equal(safeEqual('x', ''), false);
});
