# Despliegue en Render

1. Crea un Web Service desde este repositorio. Puedes usar el `render.yaml` como Blueprint.
2. Render debe usar Node.js 22.11.0 o superior.
3. Configura `APP_BASE_URL` con la URL HTTPS asignada por Render, sin barra final.
4. En WorkOS, registra como Redirect URI:
   `https://TU-SERVICIO.onrender.com/oauth/callback`
5. Comprueba que el `WORKOS_CLIENT_ID` de Render pertenece al entorno AuthKit `sleek-creek-23-staging.authkit.app`.
6. Añade en Render la API key WorkOS como `WORKOS_API_KEY`. No la pongas en GitHub.
7. `OAUTH_SIGNING_SECRET` y `RELAY_TOKEN` se generan automáticamente con el Blueprint. Si los configuras manualmente, usa secretos aleatorios distintos de al menos 32 bytes.
8. Crea una base PostgreSQL administrada en Render y configura su Internal Database URL como `DATABASE_URL` en el Web Service. No uses una URL externa si ambos servicios están en Render.\n9. El almacenamiento PostgreSQL conserva hashes de refresh tokens y sus familias; los tokens originales nunca se guardan.\n10. El estado temporal del inicio de sesión WorkOS y la conexión del plugin siguen en memoria; mantén una sola instancia mientras ese estado no se migre.
9. El health check es `/health`. El endpoint MCP es `/mcp`.
10. El callback de WorkOS es `APP_BASE_URL/oauth/callback`.

## Variables

| Variable | Obligatoria | Uso |
|---|---:|---|
| `APP_BASE_URL` | Sí | URL HTTPS pública del servicio |
| `WORKOS_CLIENT_ID` | Sí | Client ID de AuthKit |
| `WORKOS_API_KEY` | Sí | API key privada WorkOS |\n| `DATABASE_URL` | Sí | URL interna de PostgreSQL en Render para refresh tokens |
| `OAUTH_SIGNING_SECRET` | Sí | Firma de tokens OAuth emitidos por el conector |
| `RELAY_TOKEN` | Sí | Autenticación WebSocket del plugin Godot |
| `HOST` | Sí | `0.0.0.0` |
| `PORT` | Render | Puerto asignado por Render |
| `WORKOS_REDIRECT_URI` | No | Por defecto `APP_BASE_URL/oauth/callback` |
| `RATE_LIMIT_MAX` | No | 60 solicitudes por minuto |

## Conexión MCP

El servidor publica:

- `/.well-known/oauth-protected-resource/mcp`
- `/.well-known/oauth-authorization-server`
- `/oauth/register`
- `/oauth/authorize`
- `/oauth/token`
- `/mcp`

Configura el conector MCP con la URL `https://TU-SERVICIO.onrender.com/mcp` y OAuth dinámico. No configures un token fijo `MCP_TOKEN`: se ha sustituido por OAuth.
