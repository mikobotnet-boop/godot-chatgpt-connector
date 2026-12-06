import { randomUUID } from 'node:crypto';
import { WebSocket, WebSocketServer } from 'ws';
import { safeEqual } from '../security/crypto.js';
import { ToolError } from '../security/errors.js';

const MAX_PAYLOAD = 256 * 1024;
const READ_TIMEOUT_MS = 10_000;
// Mayor que APPROVAL_TIMEOUT_SEC (60 s) del plugin, para no abandonar una escritura aún aprobable.
export const APPROVAL_TIMEOUT_MS = 70_000;

/**
 * Relay entre el servidor MCP y el plugin de Godot.
 * El plugin inicia la conexión (saliente). Solo se admite una sesión a la vez.
 */
export function createRelay({ token }) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_PAYLOAD });
  let pluginSocket = null;
  const pending = new Map();

  function rejectAll(reason) {
    for (const [id, entry] of pending) {
      clearTimeout(entry.timer);
      entry.reject(new ToolError(reason, 503));
      pending.delete(id);
    }
  }

  wss.on('connection', (ws) => {
    if (pluginSocket) {
      ws.close(4009, 'ya existe una sesión activa');
      return;
    }
    pluginSocket = ws;

    ws.on('message', (data) => {
      let msg;
      try {
        msg = JSON.parse(data.toString());
      } catch {
        return;
      }
      if (!msg || typeof msg.id !== 'string') return;
      const entry = pending.get(msg.id);
      if (!entry) return;
      pending.delete(msg.id);
      clearTimeout(entry.timer);
      entry.resolve(msg);
    });

    ws.on('close', () => {
      if (pluginSocket === ws) pluginSocket = null;
      rejectAll('Godot se desconectó');
    });
  });

  return {
    /** Valida token, rechaza orígenes de navegador y rechaza una segunda sesión. */
    handleUpgrade(req, socket, head) {
      const reject = (line) => {
        socket.write(`HTTP/1.1 ${line}\r\nConnection: close\r\n\r\n`);
        socket.destroy();
      };
      if (req.headers.origin) return reject('403 Forbidden');

      const header = req.headers.authorization ?? '';
      const presented = header.startsWith('Bearer ') ? header.slice(7) : '';
      if (!safeEqual(presented, token)) return reject('401 Unauthorized');
      if (pluginSocket) return reject('409 Conflict');

      wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
    },

    send(tool, args, { approvalRequired = false, timeoutMs } = {}) {
      const waitMs = timeoutMs ?? (approvalRequired ? APPROVAL_TIMEOUT_MS : READ_TIMEOUT_MS);
      if (!pluginSocket || pluginSocket.readyState !== WebSocket.OPEN) {
        return Promise.reject(new ToolError('Godot no está conectado', 503));
      }
      const id = randomUUID();
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new ToolError('tiempo de espera agotado', 504));
        }, waitMs);
        pending.set(id, { resolve, reject, timer });
        pluginSocket.send(JSON.stringify({ id, tool, args, approval_required: approvalRequired }));
      });
    },

    isConnected: () => pluginSocket !== null,
  };
}
