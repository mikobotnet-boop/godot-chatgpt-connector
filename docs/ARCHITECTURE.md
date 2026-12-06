# Arquitectura

```
ChatGPT / Claude
   │  HTTPS (MCP streamable-http + OAuth)
   ▼
server/  (relay + servidor MCP)
   ▲  WebSocket saliente iniciado por el plugin
   │
Plugin en el editor Godot 4.8 (addons/chatgpt_connector)
   │  APIs de Godot (EditorInterface, PackedScene, UndoRedo)
   ▼
Proyecto Godot abierto
```

## Decisiones

1. **El plugin se conecta hacia afuera.** No abre puertos; funciona detrás de NAT
   y es compatible con el editor Android.
2. **Solo lectura por defecto.** Las escrituras requieren aprobación por sesión
   (`config/permissions.json`) y quedan en auditoría.
3. **Escrituras vía APIs de Godot.** Nunca se editan `.tscn`, `.tres` ni
   `project.godot` como texto plano.
4. **GitHub solo mediante pull requests**, con token de grano fino.
5. **Sin herramientas de runtime** en la primera versión.

## Flujo de una llamada

1. El modelo llama a una herramienta MCP (p. ej. `godot_get_scene_tree`).
2. `server/src/mcp/` valida la sesión y los permisos.
3. `server/src/relay/` envía el comando por WebSocket al plugin.
4. `command_router.gd` vuelve a validar contra permisos y despacha al handler.
5. El handler responde desde el editor en vivo; la respuesta regresa por el mismo camino.
6. `server/src/audit/` registra la llamada.
