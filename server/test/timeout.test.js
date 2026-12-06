import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('el servidor espera más que el plugin antes de abandonar una escritura', () => {
  const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
  const server = Number(read('../src/relay/index.js').match(/APPROVAL_TIMEOUT_MS = ([\d_]+)/)[1].replaceAll('_', ''));
  const plugin = Number(read('../../godot-plugin/addons/chatgpt_connector/command_router.gd').match(/APPROVAL_TIMEOUT_SEC := ([\d.]+)/)[1]);
  assert.ok(server > plugin * 1000);
});
