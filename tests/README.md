# Pruebas

- `server/test/`: pruebas unitarias del servidor (`npm test` en `server/`).
- `tests/godot/`: proyecto Godot mínimo para probar el plugin en 4.8 beta. Pendiente.
- `tests/server/`: integración servidor ↔ plugin. Pendiente.

## Lista manual para el plugin (4.8 beta 5)

1. Sin variables de entorno: el dock muestra el error de configuración y no conecta.
2. `ws://` remoto: rechazado. `ws://127.0.0.1` sin `ALLOW_INSECURE`: rechazado.
3. Token de menos de 32 caracteres: rechazado.
4. Escritura: aparece el panel de aprobación; sin clic en 60 s, se rechaza.
5. Ruta `res://.env`: rechazada por `path_guard.gd`.
