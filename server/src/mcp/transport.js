import { createMcpHandler, McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { dispatchTool } from './dispatch.js';
import { ToolError } from '../security/errors.js';

const toolSchemas = {
  scene_get_tree: z.object({}).strict(),
  scene_add_node: z.object({
    parent_path: z.string().max(256).optional(),
    type: z.string().min(1).max(64),
    name: z.string().min(1).max(64),
    shape: z.enum(['box', 'sphere', 'cylinder', 'capsule', 'plane']).optional(),
    position: z.array(z.number()).length(3).optional(),
  }).strict(),
  script_read: z.object({ path: z.string().min(1).max(512) }).strict(),
  script_write: z.object({
    path: z.string().min(1).max(512),
    content: z.string().max(100000),
    overwrite: z.boolean().optional(),
  }).strict(),
  script_attach: z.object({
    node_path: z.string().min(1).max(256),
    path: z.string().min(1).max(512),
  }).strict(),
  github_create_pr: z.object({
    title: z.string().min(1).max(200),
    body: z.string().max(10000).optional(),
    branch: z.string().min(1).max(100),
  }).strict(),
};

export function createMcpHandlerForConnector({ relay, registry, permissions }) {
  return createMcpHandler((context) => {
    const server = new McpServer({
      name: 'godot-chatgpt-connector',
      version: '0.3.0',
    });

    for (const [name, tool] of registry) {
      const schema = toolSchemas[name];
      if (!schema) throw new Error(`Falta el esquema MCP validado para ${name}.`);
      server.registerTool(name, {
        title: name,
        description: tool.description,
        inputSchema: schema,
        annotations: tool.access === 'read'
          ? { readOnlyHint: true, destructiveHint: false, idempotentHint: true }
          : { readOnlyHint: false, destructiveHint: true, idempotentHint: false },
      }, async (args) => {
        const scopes = context.authInfo?.scopes ?? [];
        const requiredScope = tool.access === 'write' ? 'godot:write' : 'godot:read';
        if (!scopes.includes(requiredScope)) {
          return {
            isError: true,
            content: [{ type: 'text', text: 'El token no tiene el permiso necesario para esta herramienta.' }],
          };
        }
        try {
          const result = await dispatchTool({ name, args, registry, permissions, relay });
          return {
            content: [{ type: 'text', text: JSON.stringify(result) }],
          };
        } catch (error) {
          const message = error instanceof ToolError ? error.message : 'No se pudo ejecutar la herramienta.';
          return { isError: true, content: [{ type: 'text', text: message }] };
        }
      });
    }
    return server;
  }, { legacy: 'stateless', responseMode: 'auto' });
}

export async function sendWebResponse(webResponse, res) {
  res.status(webResponse.status);
  webResponse.headers.forEach((value, name) => res.setHeader(name, value));
  if (!webResponse.body) return res.end();
  const { Readable } = await import('node:stream');
  return Readable.fromWeb(webResponse.body).pipe(res);
}
