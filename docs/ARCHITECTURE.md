# Arquitectura

```
ChatGPT / cliente MCP
   │  HTTPS: OAuth 2.1 (Authorization Code + PKCE S256)
   │  MCP: Streamable HTTP / JSON-RPC
   ▼
Servidor Node.js en Render
   ├── WorkOS AuthKit: autentica la identidad
   ├── allowlist: solo miko.bot.net@gmail.com verificado
   ├── Authorization Server OAuth: registro dinámico, consentimiento y tokens
   ├── MCP SDK oficial: herramientas, transporte y metadatos OAuth
   └── permisos → validación → auditoría
   ▲
   │ WebSocket saliente wss:// (RELAY_TOKEN independiente)
   │
Plugin Godot 4.8
   ├── permisos locales
   ├── aprobación humana obligatoria para escrituras
   └── handlers mediante APIs de Godot / UndoRedo
   ▼
Proyecto Godot abierto
```

## Decisiones

1. **El plugin se conecta hacia afuera.** No abre puertos; funciona detrás de NAT.
2. **WorkOS autentica la identidad.** El servidor solo autoriza la cuenta verificada `miko.bot.net@gmail.com`.
3. **OAuth separado del proveedor de identidad.** El conector publica los endpoints OAuth que necesita el cliente MCP y utiliza WorkOS AuthKit como autenticación upstream.
4. **PKCE S256 obligatorio.** Los clientes MCP son públicos; no se emiten secretos de cliente.
5. **Tokens limitados al recurso.** La audiencia debe coincidir con `APP_BASE_URL/mcp`; los tokens expiran en 30 minutos.
6. **Denegación por defecto** en servidor y plugin.
7. **Escrituras siempre con aprobación humana** en el editor y con scope `godot:write`.
8. **Escrituras vía APIs de Godot.** Nunca se editan `.tscn`, `.tres` ni `project.godot` como texto plano.
9. **Secretos fuera del repositorio y del proyecto.**
10. **Una sesión de plugin a la vez.**

## Flujo de una llamada

1. El cliente descubre Protected Resource Metadata y Authorization Server Metadata.
2. Registra el cliente y comienza Authorization Code + PKCE.
3. WorkOS AuthKit autentica al usuario; el servidor comprueba el correo permitido y verificado.
4. El usuario confirma el cliente, el redirect URI y los scopes solicitados.
5. El servidor emite un código de un solo uso y después un access token con audiencia `/mcp`.
6. El SDK MCP valida la petición y expone las herramientas registradas.
7. El despacho valida permisos y argumentos; las escrituras se envían al plugin con `approval_required=true`.
8. El plugin vuelve a validar permisos y solicita aprobación en el dock antes de ejecutar.
9. La respuesta vuelve por el relay y queda auditada.

## Estado operativo

El estado temporal OAuth y la conexión WebSocket del plugin se mantienen en memoria. Por ahora Render debe operar con una sola instancia. Para escalar horizontalmente se necesita almacenamiento compartido y coordinación de sesiones.
