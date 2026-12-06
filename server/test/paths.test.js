import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateResPath } from '../src/security/paths.js';

test('acepta rutas res:// normales', () => {
  assert.equal(validateResPath('res://main.tscn'), 'res://main.tscn');
  assert.equal(validateResPath('res://scripts/environment.gd'), 'res://scripts/environment.gd');
});

test('rechaza traversal y rutas absolutas', () => {
  assert.throws(() => validateResPath('/etc/passwd'));
  assert.throws(() => validateResPath('res://../secreto'));
  assert.throws(() => validateResPath('res:///etc/passwd'));
  assert.throws(() => validateResPath('res://a\\b.gd'));
  assert.throws(() => validateResPath('res://a//b.gd'));
});

test('rechaza archivos sensibles', () => {
  assert.throws(() => validateResPath('res://.env'));
  assert.throws(() => validateResPath('res://config/.env.production'));
  assert.throws(() => validateResPath('res://certs/server.pem'));
  assert.throws(() => validateResPath('res://keys/id_rsa'));
});
