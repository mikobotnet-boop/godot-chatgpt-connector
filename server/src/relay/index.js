import { WebSocketServer } from 'ws';

/**
 * Relay entre el servidor MCP y el plugin de Godot.
 * El plugin inicia la conexión (saliente), así que no hay puertos que abrir en su equipo.
 */
export function createRelay({ token }) {
  const wss = new WebSocketServer({ noServer: true });
  let pluginSocket = null;
  const pending = new Map();

  wss.on('connection', (ws) => {
    pluginSocket = ws;
    ws.on('message', (data) => {
      const msg = JSON.parse(data.toString());
      const resolve = pending.get(msg.id);
      if (resolve) {
        pending.delete(msg.id);
        resolve(msg);
      }
    });
    ws.on('close', () => { pluginSocket = null; });
  });

  return {
    handleUpgrade(req, socket, head) {
      const auth = req.headers.authorization ?? '';
      if (auth !== `Bearer ${token}`) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
    },

    /** Envía un comando al plugin y espera la respuesta. */
    send(tool, args, timeoutMs = 10000) {
      if (!pluginSocket) return Promise.reject(new Error('Godot no está conectado'));
      const id = crypto.randomUUID();
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error('tiempo de espera agotado'));
        }, timeoutMs);
        pending.set(id, (msg) => { clearTimeout(timer); resolve(msg); });
        pluginSocket.send(JSON.stringify({ id, tool, args }));
      });
    },

    isConnected: () => pluginSocket !== null,
  };
}
