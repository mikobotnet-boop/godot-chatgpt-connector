# Seguridad

## Modelo de amenazas (resumen)

| Amenaza | Mitigación |
|---|---|
| Acceso no autorizado al servidor | OAuth para ChatGPT/Claude; token por sesión para el plugin |
| Escritura accidental o maliciosa | Solo lectura por defecto; escritura requiere aprobación |
| Robo de tokens | Variables de entorno, nunca en el repositorio |
| Comandos mal formados | Validación de payloads en `server/src/godot/` y en `command_router.gd` |
| Escritura de GitHub directa a `main` | Solo PRs, token acotado |
| Datos simulados o desfasados | Lectura desde el editor en vivo, no desde memoria cacheada |

## Tokens

- `RELAY_TOKEN`: autentica al plugin. Se rota si se sospecha filtración.
- `GITHUB_TOKEN`: fine-grained, solo el repositorio objetivo, permisos mínimos
  (contenido y pull requests).
- `OAUTH_*`: credenciales del proveedor de autenticación.

## Permisos

Ver `config/permissions.json`. Cada herramienta declara `"access": "read" | "write"`.
Las de escritura requieren aprobación explícita en el dock del editor.

## Auditoría

Cada llamada registra fecha, sesión, herramienta, argumentos resumidos y resultado.
No registrar contenido completo de escenas ni secretos.

## Reportar problemas

Abre un issue privado o contacta al mantenedor antes de hacer público un fallo de seguridad.
