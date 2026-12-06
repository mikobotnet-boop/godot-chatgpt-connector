import express from 'express';
import { dispatchTool } from './dispatch.js';

/**
 * Endpoint MCP (streamable-http). Ya protegido por rate limit y Bearer en index.js.
 * TODO: JSON-RPC completo con @modelcontextprotocol/sdk (initialize, tools/list, tools/call).
 */
export function createMcpRouter({ relay, registry, permissions }) {
  const router = express.Router();

  router.post('/', async (req, res, next) => {
    try {
      const { name, arguments: args } = req.body ?? {};
      if (typeof name !== 'string') return res.status(400).json({ error: 'name requerido' });
      const result = await dispatchTool({ name, args, registry, permissions, relay });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
