import express from 'express';
import { loadTools } from './tools/index.js';

/**
 * Endpoint MCP con transporte streamable-http.
 * TODO: integrar el SDK oficial @modelcontextprotocol/sdk y OAuth antes de exponer públicamente.
 */
export function createMcpRouter({ relay }) {
  const router = express.Router();
  const tools = loadTools();

  router.post('/', async (req, res) => {
    // Placeholder: aquí va el manejo de JSON-RPC (initialize, tools/list, tools/call).
    res.status(501).json({ error: 'MCP aún no implementado', toolsRegistered: tools.map((t) => t.name) });
  });

  return router;
}
