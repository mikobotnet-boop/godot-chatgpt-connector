import { ToolError } from './errors.js';

const SENSITIVE_EXTENSIONS = ['.key', '.pem', '.p12', '.pfx', '.keystore', '.jks', '.token'];
// Carpetas internas y archivos de Godot/Git que pueden contener credenciales.
const SENSITIVE_NAMES = ['.git', '.godot', 'export_presets.cfg', 'export_credentials.cfg'];

function isSensitiveSegment(segment) {
  const s = segment.toLowerCase();
  if (SENSITIVE_NAMES.includes(s)) return true;
  if (s === '.env' || s.startsWith('.env.')) return true;
  if (SENSITIVE_EXTENSIONS.some((ext) => s.endsWith(ext))) return true;
  return s === 'id_rsa' || s.startsWith('id_rsa') || s.startsWith('credentials') || s.startsWith('secret');
}

/** Valida rutas res:// antes de enviarlas al plugin. Debe reflejar path_guard.gd. */
export function validateResPath(path) {
  if (typeof path !== 'string' || path.length === 0 || path.length > 512) {
    throw new ToolError('ruta inválida', 400);
  }
  if (!path.startsWith('res://')) throw new ToolError('la ruta debe empezar por res://', 400);

  const rel = path.slice('res://'.length);
  if (rel.length === 0 || rel.startsWith('/') || /[\\:\x00-\x1f]/.test(rel)) {
    throw new ToolError('ruta inválida', 400);
  }

  const segments = rel.split('/');
  if (segments.some((seg) => seg === '' || seg === '.' || seg === '..' || /[. ]$/.test(seg))) {
    throw new ToolError('segmentos de ruta no permitidos', 400);
  }
  if (segments.some(isSensitiveSegment)) {
    throw new ToolError('archivo sensible no permitido', 403);
  }
  return path;
}
