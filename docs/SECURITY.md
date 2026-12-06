# Seguridad

## Estado

Versión 0.2.0. Se corrigieron los 12 hallazgos de la revisión inicial. Quedan los puntos
pendientes marcados abajo; **no exponer el servidor públicamente hasta cerrarlos.**

## Hallazgos y correcciones

| # | Sev. | Hallazgo | Corrección | Dónde |
|---|---|---|---|---|
| 1 | Crítico | `/mcp` sin autenticación | Bearer obligatorio con comparación en tiempo constante. El servidor no arranca sin `MCP_TOKEN` válido | `auth/index.js`, `config.js` |
| 2 | Alto | Permisos solo en el plugin | El servidor carga `permissions.json` y falla si el registro no coincide. Denegación por defecto | `security/permissions.js`, `mcp/tools/index.js` |
| 3 | Alto | Escritura sin aprobación | Toda escritura pide aprobación en el dock; sin respuesta en 60 s o si se pierde la conexión se rechaza; el servidor espera 70 s | `command_router.gd`, `connector_dock.gd` |
| 4 | Alto | Inyección de prompts | Las escrituras no se ejecutan sin una persona en el editor. Ver riesgo residual | `command_router.gd` |
| 5 | Medio | Lectura de archivos sensibles | Bloqueo de `.env`, claves, tokens, credenciales, `.git`, `.godot` y `export_presets.cfg` en ambos lados | `path_guard.gd`, `security/paths.js` |
| 6 | Medio | Rutas con `..` sin validar en el plugin | Validación de segmentos en el plugin y en el servidor | `path_guard.gd`, `security/paths.js` |
| 7 | Medio | Conexión sin cifrar | Solo `wss://`. `ws://` únicamente en localhost con `CHATGPT_CONNECTOR_ALLOW_INSECURE=true` | `relay_client.gd` |
| 8 | Medio | Token dentro del proyecto | El token se lee de variables de entorno del sistema | `relay_client.gd`, `plugin.gd` |
| 9 | Bajo | Comparación de token no constante | `crypto.timingSafeEqual` sobre hashes SHA-256 | `security/crypto.js` |
| 10 | Bajo | Segunda conexión reemplaza a la primera | Se rechaza con 409 mientras haya una sesión activa | `relay/index.js` |
| 11 | Bajo | Sin límites ni cabeceras | Rate limit por IP, `express.json` con límite de 32 KB, cabeceras defensivas, sin `x-powered-by`, sin versión en `/health`, rechazo de `Origin`, escucha solo en 127.0.0.1 | `index.js`, `security/*` |
| 12 | Bajo | Dependencias con rangos `^` | Versiones exactas; `express` 4.22.2 y `ws` 8.23.0. **Pendiente: `npm install` y `npm audit`** | `package.json` |

## Riesgo residual

- **Inyección de prompts (4):** el contenido de escenas y scripts puede intentar convencer a la IA
  de pedir escrituras. La defensa es la aprobación humana. Revisa siempre lo que se pide antes de aprobar.
- **Rate limit detrás de túnel:** todas las peticiones llegan desde 127.0.0.1, así que el límite es global.
- **Bloqueo por nombre de archivo:** `secrets_*.gd` también se bloquea. Es intencional, aunque puede
  impedir leer archivos legítimos.
- **Token de sesión estático:** `MCP_TOKEN` y `RELAY_TOKEN` son secretos compartidos. Rótalos si se filtran.

## Pendiente antes de exponer públicamente

1. Implementar OAuth para ChatGPT/Claude (o complementar `MCP_TOKEN`).
2. Ejecutar `npm audit` y resolver lo encontrado.
3. Probar el dock de aprobación dentro del editor Godot 4.8 beta.
4. Confirmar la API de docks en beta5.

## Tokens

- `RELAY_TOKEN`: autentica al plugin. Mínimo 32 caracteres.
- `MCP_TOKEN`: autentica a ChatGPT/Claude en `/mcp`. Mínimo 32 caracteres.
- `GITHUB_TOKEN`: fine-grained, solo el repositorio objetivo, solo pull requests.
- Ninguno debe aparecer en el repositorio ni en `project.godot`.

## Auditoría

Cada llamada registra herramienta, acceso, resultado y motivo de denegación. Nunca registra argumentos ni contenido de escenas.

## Reportar problemas

Abre un issue privado o contacta al mantenedor antes de hacer público un fallo de seguridad.
