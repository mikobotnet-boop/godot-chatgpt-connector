# Seguridad

## Identidad y autorización

- WorkOS AuthKit autentica la identidad upstream.
- Solo se autoriza la cuenta verificada `miko.bot.net@gmail.com`.
- La comprobación se ejecuta al regresar de WorkOS y nuevamente al validar cada token MCP.
- El servidor actúa como Authorization Server OAuth para los clientes MCP: registro dinámico limitado, Authorization Code, PKCE S256 obligatorio y tokens firmados con audiencia exacta `APP_BASE_URL/mcp`.
- Los clientes son públicos: no se emiten ni se aceptan secretos de cliente.
- Los códigos de autorización son de un solo uso y caducan a los dos minutos. Los access tokens caducan a los treinta minutos.
- No se emiten refresh tokens. Para renovar, el cliente debe repetir la autorización.
- Los estados OAuth y códigos de autorización se mantienen en memoria. En Render se debe mantener una sola instancia hasta incorporar un almacén compartido y persistente.

## WorkOS

Configura en WorkOS la Redirect URI exacta:

`https://TU-SERVICIO.onrender.com/oauth/callback`

El dominio AuthKit configurado para esta integración es `sleek-creek-23-staging.authkit.app` y debe pertenecer al mismo entorno que `WORKOS_CLIENT_ID`. El SDK oficial genera el flujo AuthKit con `provider=authkit`; la API key permanece exclusivamente en el servidor.

## MCP

- Transporte oficial `@modelcontextprotocol/server`, Streamable HTTP y JSON-RPC.
- Protected Resource Metadata (RFC 9728) y Authorization Server Metadata (RFC 8414).
- La audiencia del token debe coincidir exactamente con `APP_BASE_URL/mcp`.
- Las herramientas no declaradas se deniegan.
- Las herramientas de escritura siguen requiriendo aprobación explícita en Godot.
- Se exige además el scope `godot:write` para las escrituras y `godot:read` para las lecturas.

## Relay y ejecución

- El plugin Godot conserva su token independiente `RELAY_TOKEN`.
- El WebSocket saliente exige token Bearer y rechaza conexiones de navegador.
- Las rutas sensibles y la validación de argumentos existentes se conservan.
- Los registros no incluyen argumentos completos, contenido de escenas ni secretos.
- Render debe ejecutar una sola instancia mientras el relay y el estado OAuth sean locales a memoria.

## Secretos de Render

Configura `WORKOS_API_KEY`, `OAUTH_SIGNING_SECRET` y `RELAY_TOKEN` como secretos en Render. Nunca los guardes en GitHub, en el proyecto Godot ni en conversaciones.

Genera secretos con:

```sh
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```
