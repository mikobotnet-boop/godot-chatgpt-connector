import express from 'express';
import { config, assertConfig } from './config.js';
import { securityHeaders } from './security/headers.js';
import { createRateLimiter } from './security/rateLimit.js';
import { requireBearer } from './auth/index.js';
import { createRelay } from './relay/index.js';
import { createMcpRouter } from './mcp/transport.js';
import { loadPermissions } from './security/permissions.js';
import { buildRegistry, assertRegistryMatchesPermissions } from './mcp/tools/index.js';
import { ToolError } from './security/errors.js';

assertConfig();

const permissions = loadPermissions(config.permissionsPath);
const registry = buildRegistry();
assertRegistryMatchesPermissions(registry, permissions);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', false);
app.use(securityHeaders);
app.use(express.json({ limit: '32kb' }));

app.get('/health', (_req, res) => res.json({ ok: true }));

const relay = createRelay({ token: config.relayToken });
app.use(
  '/mcp',
  createRateLimiter(config.rateLimit),
  requireBearer(config.mcpToken),
  createMcpRouter({ relay, registry, permissions }),
);

app.use((req, res) => res.status(404).json({ error: 'no encontrado' }));

// Manejador de errores: nunca expone stack traces.
app.use((err, _req, res, _next) => {
  if (err instanceof ToolError) return res.status(err.status).json({ error: err.message });
  if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') {
    return res.status(400).json({ error: 'solicitud inválida' });
  }
  console.error('error interno');
  res.status(500).json({ error: 'error interno' });
});

const server = app.listen(config.port, config.host, () => {
  console.log(`Servidor escuchando en http://${config.host}:${config.port}`);
});

server.on('upgrade', (req, socket, head) => {
  if (req.url === '/relay') relay.handleUpgrade(req, socket, head);
  else socket.destroy();
});
