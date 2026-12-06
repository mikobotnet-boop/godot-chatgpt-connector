import { decide } from '../security/permissions.js';
import { ToolError } from '../security/errors.js';
import { audit } from '../audit/logger.js';

/** Única vía para ejecutar herramientas: permisos, validación, relay y auditoría. */
export async function dispatchTool({ name, args = {}, registry, permissions, relay }) {
  const tool = registry.get(name);
  if (!tool) {
    audit({ tool: name, outcome: 'denied', reason: 'desconocida' });
    throw new ToolError('herramienta desconocida', 404);
  }

  const decision = decide(permissions, name);
  if (!decision.allowed) {
    audit({ tool: name, outcome: 'denied', reason: decision.reason });
    throw new ToolError('herramienta no permitida', 403);
  }

  if (typeof args !== 'object' || args === null || Array.isArray(args)) {
    throw new ToolError('argumentos inválidos', 400);
  }
  const safeArgs = tool.validate(args);

  try {
    const result = await relay.send(name, safeArgs, { approvalRequired: decision.requiresApproval });
    audit({ tool: name, access: decision.access, outcome: result.ok ? 'ok' : 'error' });
    return result;
  } catch (err) {
    audit({ tool: name, access: decision.access, outcome: 'error', reason: err.message });
    throw err;
  }
}
