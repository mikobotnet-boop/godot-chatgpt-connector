import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dispatchTool } from '../src/mcp/dispatch.js';
import { buildRegistry } from '../src/mcp/tools/index.js';
import { loadPermissions } from '../src/security/permissions.js';

const PERMS = new URL('../../config/permissions.json', import.meta.url).pathname;

function fakeRelay(log = []) {
  return {
    send: async (tool, args, opts) => {
      log.push({ tool, args, opts });
      return { ok: true, tool };
    },
  };
}

test('herramienta desconocida devuelve 404', async () => {
  await assert.rejects(
    dispatchTool({ name: 'nope_nope', registry: buildRegistry(), permissions: loadPermissions(PERMS), relay: fakeRelay() }),
    { status: 404 },
  );
});

test('lectura se reenvía sin aprobación', async () => {
  const log = [];
  await dispatchTool({ name: 'scene_get_tree', args: {}, registry: buildRegistry(), permissions: loadPermissions(PERMS), relay: fakeRelay(log) });
  assert.equal(log[0].opts.approvalRequired, false);
});

test('escritura se reenvía marcada como requiere aprobación', async () => {
  const log = [];
  await dispatchTool({
    name: 'github_create_pr',
    args: { title: 'Cambio', branch: 'feature/x' },
    registry: buildRegistry(),
    permissions: loadPermissions(PERMS),
    relay: fakeRelay(log),
  });
  assert.equal(log[0].opts.approvalRequired, true);
});

test('no se puede escribir en main', async () => {
  await assert.rejects(
    dispatchTool({
      name: 'github_create_pr',
      args: { title: 'x', branch: 'main' },
      registry: buildRegistry(),
      permissions: loadPermissions(PERMS),
      relay: fakeRelay(),
    }),
    { status: 400 },
  );
});

test('argumentos inesperados en lectura se rechazan', async () => {
  await assert.rejects(
    dispatchTool({ name: 'scene_get_tree', args: { x: 1 }, registry: buildRegistry(), permissions: loadPermissions(PERMS), relay: fakeRelay() }),
    { status: 400 },
  );
});

const run = (name, args, log) =>
  dispatchTool({ name, args, registry: buildRegistry(), permissions: loadPermissions(PERMS), relay: fakeRelay(log) });

test('las herramientas de edición piden aprobación', async () => {
  const log = [];
  await run('scene_add_node', { type: 'MeshInstance3D', name: 'Cubo', shape: 'box' }, log);
  await run('script_write', { path: 'res://scripts/a.gd', content: 'extends Node\n' }, log);
  await run('script_attach', { node_path: 'Cubo', path: 'res://scripts/a.gd' }, log);
  assert.deepEqual(log.map((e) => e.opts.approvalRequired), [true, true, true]);
});

test('no se puede escribir el conector ni salir de la escena', async () => {
  await assert.rejects(run('script_write', { path: 'res://Addons/chatgpt_connector/plugin.gd', content: '' }), { status: 403 });
  await assert.rejects(run('script_write', { path: 'res://project.godot', content: '' }), { status: 403 });
  await assert.rejects(run('scene_add_node', { parent_path: '../x', type: 'Node', name: 'a' }), { status: 400 });
});
