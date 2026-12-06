import express from 'express';
import { config, assertConfig } from './config.js';
import { createRelay } from './relay/index.js';
import { createMcpRouter } from './mcp/transport.js';

assertConfig();

const app = express();
app.use(express.json());

app.get('/health', (_req, res) => res.json({ ok: true, version: '0.1.0' }));

const relay = createRelay({ token: config.relayToken });
app.use('/mcp', createMcpRouter({ relay }));

const server = app.listen(config.port, () => {
  console.log(`Servidor escuchando en http://localhost:${config.port}`);
});

server.on('upgrade', (req, socket, head) => {
  if (req.url === '/relay') relay.handleUpgrade(req, socket, head);
  else socket.destroy();
});
