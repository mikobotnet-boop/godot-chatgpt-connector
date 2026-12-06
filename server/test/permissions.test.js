import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadPermissions, decide } from '../src/security/permissions.js';

const SOURCE = new URL('../../config/permissions.json', import.meta.url);
const PLUGIN_COPY = new URL('../../godot-plugin/addons/chatgpt_connector/permissions.json', import.meta.url);

function writeTemp(obj) {
  const dir = mkdtempSync(join(tmpdir(), 'perm-'));
  const file = join(dir, 'p.json');
  writeFileSync(file, JSON.stringify(obj));
  return file;
}

test('herramientas no declaradas se deniegan', () => {
  const perms = loadPermissions(SOURCE);
  assert.equal(decide(perms, 'inventada_tool').allowed, false);
});

test('escritura siempre requiere aprobación aunque el archivo diga lo contrario', () => {
  const perms = loadPermissions(writeTemp({ script_write: { access: 'write', requires_approval: false } }));
  assert.equal(perms.get('script_write').requiresApproval, true);
});

test('acceso inválido lanza error', () => {
  assert.throws(() => loadPermissions(writeTemp({ scene_get_tree: { access: 'admin' } })));
});

test('nombre de herramienta inválido lanza error', () => {
  assert.throws(() => loadPermissions(writeTemp({ '../hack': { access: 'read' } })));
});

test('la copia del plugin coincide con config/permissions.json', () => {
  const a = JSON.parse(readFileSync(SOURCE, 'utf8'));
  const b = JSON.parse(readFileSync(PLUGIN_COPY, 'utf8'));
  assert.deepEqual(b, a);
});
