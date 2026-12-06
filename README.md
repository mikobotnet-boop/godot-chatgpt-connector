# godot-chatgpt-connector

Conector para que ChatGPT y otros clientes MCP trabajen con el editor Godot 4.8 mediante un servidor MCP remoto y un plugin Godot.

**Estado:** v0.3.0 en revisión en el [PR #3](https://github.com/mikobotnet-boop/godot-chatgpt-connector/pull/3). El transporte MCP Streamable HTTP y el flujo OAuth con WorkOS están implementados en la rama; falta la validación real con WorkOS, Render y el editor Godot antes de producción.

## Arquitectura

ChatGPT/cliente MCP → HTTPS (MCP Streamable HTTP + OAuth) → servidor en Render → WebSocket saliente → plugin en Godot.
Ver [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Seguridad

- WorkOS AuthKit autentica la cuenta.
- Solo se permite `miko.bot.net@gmail.com`, con correo verificado.
- El servidor emite tokens OAuth limitados al recurso MCP y exige PKCE S256.
- Las herramientas no declaradas se deniegan.
- Las operaciones de escritura conservan la aprobación humana dentro de Godot.
- El relay del plugin usa un token separado del acceso MCP.
- En Android, el token del relay se introduce en el dock, se oculta en pantalla y permanece solo en memoria; no se guarda en el proyecto.

Lee [docs/SECURITY.md](docs/SECURITY.md) antes de desplegar.

## Desarrollo local

1. En `server/`, copia `.env.example` a `.env`.
2. Configura `APP_BASE_URL=http://localhost:8787`, `WORKOS_CLIENT_ID`, `WORKOS_API_KEY`, `OAUTH_SIGNING_SECRET` y `RELAY_TOKEN`.
3. Registra en WorkOS la Redirect URI exacta `http://localhost:8787/oauth/callback` para pruebas locales.
4. Ejecuta:
   ```bash
   npm install
   npm test
   npm start
   ```
5. Para conectar un cliente MCP remoto durante desarrollo, publica el servidor mediante un túnel HTTPS y usa la URL pública como `APP_BASE_URL`. Registra esa misma URL más `/oauth/callback` en WorkOS.

No reutilices secretos de producción en desarrollo.

## Plugin Godot

Copia `godot-plugin/addons/chatgpt_connector/` a `res://addons/chatgpt_connector/` en tu proyecto y activa el plugin desde Ajustes del proyecto → Plugins.

### Godot Android

1. Abre el dock **ChatGPT Connector**.
2. Comprueba que la URL sea `wss://godot-chatgpt-connector.onrender.com/relay`.
3. Pega el valor actual de `RELAY_TOKEN` de Render en el campo protegido.
4. Pulsa **Conectar** y espera el estado **Conectado**.

El token se borra del campo al pulsar Conectar. El complemento lo conserva solo en memoria mientras está conectado. Al cerrar o desactivar el complemento, se elimina de memoria; tendrás que introducirlo de nuevo en la siguiente sesión. No se guarda en `project.godot`, archivos del proyecto ni Git.

### Escritorio

Se conserva la configuración por variables de entorno del sistema:

```text
CHATGPT_CONNECTOR_URL=wss://TU-SERVIDOR/relay
CHATGPT_CONNECTOR_TOKEN=EL_MISMO_RELAY_TOKEN
```

Para pruebas locales sin TLS, el plugin solo permite `ws://127.0.0.1` o `ws://localhost` con `CHATGPT_CONNECTOR_ALLOW_INSECURE=true`.

## Render

Consulta [docs/RENDER_DEPLOYMENT.md](docs/RENDER_DEPLOYMENT.md). El Blueprint está en `render.yaml`.

## Pruebas

- Servidor: `npm test`.
- CI: instalación, auditoría de dependencias de producción y pruebas unitarias.
- La integración real WorkOS ↔ cliente MCP ↔ Render y Godot Android requiere validación en el dispositivo/editor de destino.

## Licencia

Pendiente de definir.
