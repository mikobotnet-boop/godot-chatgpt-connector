import { readFileSync } from 'node:fs';

const TOOL_NAME = /^[a-z]+_[a-z_]+$/;

/**
 * Carga config/permissions.json. Falla cerrado: cualquier entrada inválida lanza error.
 * Las herramientas de escritura siempre requieren aprobación, aunque el archivo diga lo contrario.
 */
export function loadPermissions(path) {
  const raw = JSON.parse(readFileSync(path, 'utf8'));
  const rules = new Map();
  for (const [tool, rule] of Object.entries(raw)) {
    if (!TOOL_NAME.test(tool)) throw new Error(`nombre de herramienta inválido: ${tool}`);
    if (rule?.access !== 'read' && rule?.access !== 'write') {
      throw new Error(`acceso inválido en ${tool}: debe ser "read" o "write"`);
    }
    rules.set(tool, {
      access: rule.access,
      requiresApproval: rule.access === 'write' || rule.requires_approval === true,
    });
  }
  return rules;
}

/** Decisión por defecto: denegar si la herramienta no está declarada. */
export function decide(permissions, tool) {
  const rule = permissions.get(tool);
  if (!rule) return { allowed: false, reason: 'herramienta no declarada' };
  return { allowed: true, ...rule };
}
