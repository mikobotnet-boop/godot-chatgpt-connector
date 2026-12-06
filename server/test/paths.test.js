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

test('rechaza credenciales de Godot/Git y trucos de nombre', () => {
  for (const p of [
    'res://.godot/export_credentials.cfg', 'res://export_presets.cfg', 'res://.git/config',
    'res://api.token', 'res://server.pem.', 'res://.env ', 'res://a.gd:stream', 'res://a\n.gd',
  ]) {
    assert.throws(() => validateResPath(p), p);
  }
});
