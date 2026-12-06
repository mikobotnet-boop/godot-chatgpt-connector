import express from 'express';
import { Readable } from 'node:stream';
import { config, assertConfig, getWorkosRedirectUri } from './config.js';
import { securityHeaders } from './security/headers.js';
import { createRateLimiter } from './security/rateLimit.js';
import { createRelay } from './relay/index.js';
import { createMcpHandlerForConnector, sendWebResponse } from './mcp/transport.js';
import { loadPermissions } from './security/permissions.js';
import { buildRegistry, assertRegistryMatchesPermissions } from './mcp/tools/index.js';
import { ToolError } from './security/errors.js';
import { createOAuthService } from './auth/index.js';
import { createRefreshTokenStore } from './auth/refreshTokenStore.js';
import { createDcrDiagnostics } from './auth/dcrDiagnostics.js';
import { oauthMetadataResponse, getOAuthProtectedResourceMetadataUrl } from '@modelcontextprotocol/server';

assertConfig();

const permissions = loadPermissions(config.permissionsPath);
const registry = buildRegistry();
assertRegistryMatchesPermissions(registry, permissions);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(securityHeaders);

const relay = createRelay({ token: config.relayToken });
const refreshTokenStore = createRefreshTokenStore();
await refreshTokenStore.initialize();
const oauth = createOAuthService({ config, refreshTokenStore });
const mcp = createMcpHandlerForConnector({ relay, registry, permissions });
const appUrl = new URL(config.appBaseUrl);
const mcpUrl = new URL('/mcp', appUrl);
const metadataUrl = getOAuthProtectedResourceMetadataUrl(mcpUrl);
const oauthMetadata = {
  issuer: config.appBaseUrl,
  authorization_endpoint: `${config.appBaseUrl}/oauth/authorize`,
  token_endpoint: `${config.appBaseUrl}/oauth/token`,
  registration_endpoint: `${config.appBaseUrl}/oauth/register`,
  response_types_supported: ['code'],
  grant_types_supported: ['authorization_code', 'refresh_token'],
  token_endpoint_auth_methods_supported: ['none'],
  code_challenge_methods_supported: ['S256'],
  scopes_supported: ['godot:read', 'godot:write'],
};

function enforceHost(req, res, next) {
  if (req.headers.host !== appUrl.host) return res.status(421).json({ error: 'host no permitido' });
  next();
}
app.use(enforceHost);

function toWebRequest(req) {
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (Array.isArray(value)) headers.set(name, value.join(', '));
    else if (value !== undefined) headers.set(name, value);
  }
  const hasBody = !['GET', 'HEAD'].includes(req.method.toUpperCase());
  return new Request(new URL(req.originalUrl, config.appBaseUrl), {
    method: req.method,
    headers,
    ...(hasBody ? { body: Readable.toWeb(req), duplex: 'half' } : {}),
  });
}

app.get('/health', (_req, res) => res.json({ ok: true }));

const rateLimit = createRateLimiter(config.rateLimit);
const dcrDiagnostics = createDcrDiagnostics();
// Limitar antes de parsear cuerpos evita consumir CPU/memoria con peticiones DCR abusivas.
// El diagnóstico permanece primero para registrar también respuestas 429 y errores JSON.
app.post('/oauth/register', dcrDiagnostics, rateLimit, express.json({ limit: '16kb', type: 'application/json' }), oauth.registerClient);
app.get('/oauth/authorize', rateLimit, oauth.authorize);
app.get('/oauth/callback', rateLimit, oauth.callback);
app.get('/oauth/consent', rateLimit, oauth.consentPage);
app.post('/oauth/consent', rateLimit, express.urlencoded({ extended: false, limit: '8kb' }), oauth.consent);
app.post('/oauth/token', rateLimit, express.urlencoded({ extended: false, limit: '16kb' }), oauth.token);

app.all('/.well-known/oauth-protected-resource/mcp', async (req, res, next) => {
  try {
    const response = oauthMetadataResponse(toWebRequest(req), {
      oauthMetadata,
      resourceServerUrl: mcpUrl,
      scopesSupported: ['godot:read', 'godot:write'],
      resourceName: 'Godot ChatGPT Connector',
    });
    if (!response) return res.status(404).end();
    await sendWebResponse(response, res);
  } catch (error) { next(error); }
});
app.all('/.well-known/oauth-authorization-server', async (req, res, next) => {
  try {
    const response = oauthMetadataResponse(toWebRequest(req), {
      oauthMetadata,
      resourceServerUrl: mcpUrl,
      scopesSupported: ['godot:read', 'godot:write'],
      resourceName: 'Godot ChatGPT Connector',
    });
    if (!response) return res.status(404).end();
    await sendWebResponse(response, res);
  } catch (error) { next(error); }
});

app.all('/mcp', rateLimit, async (req, res, next) => {
  try {
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    const authInfo = oauth.verifyAccessToken(token);
    if (!authInfo) {
      res.set('WWW-Authenticate', `Bearer resource_metadata="${metadataUrl}"`);
      return res.status(401).json({ error: 'no autorizado' });
    }
    const response = await mcp.fetch(toWebRequest(req), { authInfo });
    await sendWebResponse(response, res);
  } catch (error) { next(error); }
});

app.use((req, res) => res.status(404).json({ error: 'no encontrado' }));
app.use((err, _req, res, _next) => {
  if (err instanceof ToolError) return res.status(err.status).json({ error: err.message });
  if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') {
    return res.status(400).json({ error: 'solicitud inválida' });
  }
  console.error('error interno');
  res.status(500).json({ error: 'error interno' });
});

const server = app.listen(config.port, config.host, () => {
  console.log(`Servidor escuchando en ${config.host}:${config.port}; OAuth callback: ${getWorkosRedirectUri()}`);
});
server.on('upgrade', (req, socket, head) => {
  if (req.url === '/relay') relay.handleUpgrade(req, socket, head);
  else socket.destroy();
});
