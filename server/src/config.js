import 'dotenv/config';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const env = process.env;

export const ALLOWED_EMAIL = 'miko.bot.net@gmail.com';

export const config = {
  host: env.HOST ?? '0.0.0.0',
  port: Number(env.PORT ?? 8787),
  appBaseUrl: (env.APP_BASE_URL ?? '').replace(/\/$/, ''),
  workosClientId: env.WORKOS_CLIENT_ID ?? '',
  workosApiKey: env.WORKOS_API_KEY ?? '',\n  databaseUrl: env.DATABASE_URL ?? '',
  workosRedirectUri: env.WORKOS_REDIRECT_URI ?? '',
  oauthSigningSecret: env.OAUTH_SIGNING_SECRET ?? '',
  allowedEmail: ALLOWED_EMAIL,
  relayToken: env.RELAY_TOKEN ?? '',
  rateLimit: { windowMs: 60_000, max: Number(env.RATE_LIMIT_MAX ?? 60) },
  permissionsPath: env.PERMISSIONS_PATH
    ? resolve(env.PERMISSIONS_PATH)
    : resolve(here, '../../config/permissions.json'),
  github: {
    token: env.GITHUB_TOKEN ?? '',
    repo: env.GITHUB_REPO ?? '',
  },
};

export function getWorkosRedirectUri() {
  return config.workosRedirectUri || (config.appBaseUrl ? `${config.appBaseUrl}/oauth/callback` : '');
}

function isStrongSecret(value) {
  return typeof value === 'string' && Buffer.byteLength(value, 'utf8') >= 32;
}

export function assertConfig() {
  let base;
  try {
    base = new URL(config.appBaseUrl);
  } catch {
    throw new Error('APP_BASE_URL debe ser la URL pública HTTPS del servicio Render.');
  }
  if (base.pathname !== '/' || base.search || base.hash) {
    throw new Error('APP_BASE_URL debe contener solo el origen público, sin ruta ni parámetros.');
  }
  if (base.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(base.hostname)) {
    throw new Error('APP_BASE_URL debe usar HTTPS fuera de localhost.');
  }
  if (!config.databaseUrl.startsWith('postgres://') && !config.databaseUrl.startsWith('postgresql://')) {\n    throw new Error('DATABASE_URL debe apuntar a una base PostgreSQL persistente.');\n  }\n  if (!config.workosClientId.startsWith('client_')) {
    throw new Error('WORKOS_CLIENT_ID no está configurado correctamente.');
  }
  if (!config.workosApiKey.startsWith('sk_')) {
    throw new Error('WORKOS_API_KEY debe configurarse como secreto en Render.');
  }
  const redirect = new URL(getWorkosRedirectUri());
  if (redirect.origin !== base.origin || redirect.pathname !== '/oauth/callback' || redirect.search || redirect.hash) {
    throw new Error('WORKOS_REDIRECT_URI debe ser APP_BASE_URL/oauth/callback.');
  }
  if (!isStrongSecret(config.oauthSigningSecret)) {
    throw new Error('OAUTH_SIGNING_SECRET debe contener al menos 32 bytes aleatorios.');
  }
  if (!isStrongSecret(config.relayToken)) {
    throw new Error('RELAY_TOKEN debe tener al menos 32 bytes aleatorios.');
  }
  if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535) {
    throw new Error('PORT no es válido.');
  }
}
