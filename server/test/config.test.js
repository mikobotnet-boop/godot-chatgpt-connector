import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateRes } from '../src/godot/validate.js';

test('acepta rutas res://', () => {
  assert.equal(validateRes('res://main.tscn'), 'res://main.tscn');
});

test('rechaza rutas fuera de res://', () => {
  assert.throws(() => validateRes('/etc/passwd'));
  assert.throws(() => validateRes('res://../secreto'));
});
