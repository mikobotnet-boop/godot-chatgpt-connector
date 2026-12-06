# Arquitectura

```
ChatGPT / Claude
   │  HTTPS (MCP + Bearer; OAuth pendiente)
   ▼
server/ (127.0.0.1)  ── rate limit → auth → dispatch (permisos, validación, auditoría)
   ▲  WebSocket saliente wss:// iniciado por el plugin (Bearer RELAY_TOKEN)
   │
Plugin Godot 4.8 (addons/chatgpt_connector)
   │  permisos locales → aprobación humana (escrituras) → handlers
   ▼
Proyecto Godot abierto (APIs de Godot, UndoRedo)
```

## Decisiones

1. **El plugin se conecta hacia afuera.** No abre puertos; funciona detrás de NAT.
2. **Denegación por defecto** en servidor y plugin.
3. **Escrituras siempre con aprobación humana** en el editor.
4. **Escrituras vía APIs de Godot.** Nunca se editan `.tscn`, `.tres` ni `project.godot` como texto.
5. **Secretos fuera del repositorio y del proyecto.**
6. **Una sesión de plugin a la vez.**

## Fuente de verdad de permisos

`config/permissions.json` es la fuente. Su copia en `godot-plugin/addons/chatgpt_connector/permissions.json`
debe ser idéntica; `npm test` lo verifica.
