# Pruebas

- `server/test/`: pruebas unitarias del servidor ejecutadas con `npm test`.
- CI ejecuta `npm install`, `npm audit --omit=dev --audit-level=moderate` y `npm test`.
- El conjunto actual contiene 22 pruebas y comprueba despacho, permisos, rutas, límites, PKCE, registro dinámico, consentimiento y rechazo de cuentas no autorizadas.
- `tests/godot/`: proyecto Godot mínimo para probar el plugin en 4.8 beta. Pendiente.
- `tests/server/`: integración real servidor ↔ plugin. Pendiente.

## Validación manual del plugin (4.8 beta)

1. Sin variables de entorno: el dock muestra el error de configuración y no conecta.
2. `ws://` remoto: rechazado. `ws://127.0.0.1` sin `CHATGPT_CONNECTOR_ALLOW_INSECURE=true`: rechazado.
3. Token de menos de 32 caracteres: rechazado.
4. Escritura: aparece el panel de aprobación; sin clic en 60 s, se rechaza.
5. Ruta `res://.env`: rechazada por `path_guard.gd`.

## Validación pendiente

- Login real con el dominio AuthKit configurado.
- Descubrimiento OAuth y conexión MCP desde el cliente final.
- Despliegue y reinicio del servicio en Render.
- Conexión WebSocket desde Godot 4.8 Android.
- Ejecución de herramientas de lectura y escritura, comprobando la aprobación humana.
