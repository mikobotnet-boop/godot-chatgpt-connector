# Compatibilidad

| Versión de Godot | Estado | Notas |
|---|---|---|
| 4.8 beta 4 (commit b070e63b) | Objetivo principal | Probablemente la última beta de regresiones |
| 4.8 beta 5 (commit a661dfdb) | Objetivo principal | Versión a probar primero |
| 4.7.2 estable | Por verificar | Útil para descartar problemas específicos de beta |
| 4.7 o inferior | No soportado | La API de docks cambió en 4.8 |

## Puntos a verificar en 4.8

- **Docks:** los editores de pantalla principal pasaron a ser docks. Confirmar
  la API de `add_control_to_dock` y los tipos de slot en la beta usada.
- **UndoRedo:** confirmar que las acciones de escena aparecen en el historial.
- **Plugins en el editor:** confirmar que `EditorPlugin` se carga sin advertencias.

Registrar cada verificación con fecha y versión exacta en esta tabla.
