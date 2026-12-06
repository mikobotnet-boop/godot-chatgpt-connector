# godot-chatgpt-connector

Conector que permite a ChatGPT y Claude trabajar con el editor de Godot 4.8 beta mediante MCP.

**Estado:** v0.2.0. Seguridad base implementada; OAuth y transporte MCP completo pendientes.
Antes de exponer el servidor públicamente, lee [docs/SECURITY.md](docs/SECURITY.md).

## Arquitectura

ChatGPT/Claude → HTTPS (MCP) → `server/` ← WebSocket saliente ← plugin en el editor Godot.
Ver [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Puesta en marcha (desarrollo)

1. **Servidor**
   ```bash
   cd server
   cp .env.example .env     # completa RELAY_TOKEN y MCP_TOKEN (32+ caracteres)
   npm install
   npm test
   npm start
   ```
2. **Plugin**: copia `godot-plugin/addons/chatgpt_connector/` a tu proyecto y actívalo en
   Proyecto → Configuración del proyecto → Plugins.
3. **Variables de entorno del sistema** (no del proyecto), antes de abrir Godot:
   ```
   CHATGPT_CONNECTOR_URL=wss://tu-dominio/relay
   CHATGPT_CONNECTOR_TOKEN=<mismo valor que RELAY_TOKEN>
   ```
   Para pruebas locales sin TLS: `CHATGPT_CONNECTOR_URL=ws://127.0.0.1:8787/relay` y
   `CHATGPT_CONNECTOR_ALLOW_INSECURE=true`.
4. **Exposición HTTPS** con cloudflared o ngrok apuntando a `127.0.0.1:8787`.

## Pruebas

- `server/`: `npm test` (crypto, rutas, permisos, despacho, rate limit).
- Plugin: sin pruebas automáticas todavía. Ver [tests/README.md](tests/README.md).

## Licencia

Pendiente de definir.
