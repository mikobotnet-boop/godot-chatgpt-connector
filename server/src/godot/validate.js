/** Validación de payloads antes de enviarlos al plugin. */
export function validateRes(path) {
  if (typeof path !== 'string' || !path.startsWith('res://') || path.includes('..')) {
    throw new Error('ruta inválida: debe empezar por res:// y no contener ..');
  }
  return path;
}
