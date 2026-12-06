import 'dotenv/config';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const env = process.env;
const PLACEHOLDER = /cambia|change|example|xxxx|todo/i;

export const config = {
  host: env.HOST ?? '127.0.0.1',
  port: Number(env.PORT ?? 8787),
  relayToken: env.RELAY_TOKEN ?? '',
  mcpToken: env.MCP_TOKEN ?? '',
  rateLimit: { windowMs: 60_000, max: Number(env.RATE_LIMIT_MAX ?? 60) },
  permissionsPath: env.PERMISSIONS_PATH
    ? resolve(env.PERMISSIONS_PATH)
    : resolve(here, '../../config/permissions.json'),
  github: {
    token: env.GITHUB_TOKEN ?? '',
    repo: env.GITHUB_REPO ?? '',
  },
};

function isStrongSecret(value) {
  return typeof value === 'string' && value.length >= 32 && !PLACEHOLDER.test(value);
}

/** Falla al arrancar si falta autenticación. Ningún endpoint queda abierto por omisión. */
export function assertConfig() {
  if (!isStrongSecret(config.relayToken)) {
    throw new Error('RELAY_TOKEN debe tener al menos 32 caracteres y no ser un valor de ejemplo.');
  }
  if (!isStrongSecret(config.mcpToken)) {
    throw new Error('MCP_TOKEN debe tener al menos 32 caracteres. OAuth aún no está implementado.');
  }
}
