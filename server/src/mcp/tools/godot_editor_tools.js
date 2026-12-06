import { ToolError } from '../../security/errors.js';
import { validateResPath } from '../../security/paths.js';

const SHAPES = ['box', 'sphere', 'cylinder', 'capsule', 'plane'];
const MAX_SCRIPT = 100_000;

function onlyKeys(args, keys) {
  if (Object.keys(args).some((k) => !keys.includes(k))) throw new ToolError('argumento no admitido', 400);
}

function nodePath(value) {
  if (typeof value !== 'string' || value.length < 1 || value.length > 256 ||
      value.startsWith('/') || value.includes('%') || value.split('/').includes('..')) {
    throw new ToolError('ruta de nodo inválida', 400);
  }
  return value;
}

/** Solo .gd fuera de addons/. Debe reflejar _check_writable en script_handler.gd. */
function writableScript(value) {
  const path = validateResPath(value);
  const lower = path.toLowerCase();
  if (!lower.endsWith('.gd') || lower.startsWith('res://addons/')) {
    throw new ToolError('solo se permiten scripts .gd fuera de res://addons/', 403);
  }
  return path;
}

export const sceneAddNode = {
  name: 'scene_add_node',
  access: 'write',
  description: 'Añade un nodo a la escena abierta. shape solo vale para MeshInstance3D. Requiere aprobación en Godot.',
  validate(args) {
    onlyKeys(args, ['parent_path', 'type', 'name', 'shape', 'position']);
    const { parent_path = '.', type, name, shape, position } = args;
    if (typeof type !== 'string' || !/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(type)) throw new ToolError('tipo inválido', 400);
    if (typeof name !== 'string' || !/^[\p{L}\p{N}_ -]{1,64}$/u.test(name)) throw new ToolError('nombre inválido', 400);
    if (shape !== undefined && (type !== 'MeshInstance3D' || !SHAPES.includes(shape))) throw new ToolError('shape inválido', 400);
    if (position !== undefined && !(Array.isArray(position) && position.length === 3 && position.every(Number.isFinite))) {
      throw new ToolError('posición inválida', 400);
    }
    return { parent_path: nodePath(parent_path), type, name, ...(shape && { shape }), ...(position && { position }) };
  },
};

export const scriptRead = {
  name: 'script_read',
  access: 'read',
  description: 'Lee un archivo de script del proyecto (ruta res://).',
  validate(args) {
    onlyKeys(args, ['path']);
    return { path: validateResPath(args.path) };
  },
};

export const scriptWrite = {
  name: 'script_write',
  access: 'write',
  description: 'Crea un script .gd. Para reemplazar uno existente usa overwrite. Requiere aprobación en Godot.',
  validate(args) {
    onlyKeys(args, ['path', 'content', 'overwrite']);
    const { path, content, overwrite = false } = args;
    if (typeof content !== 'string' || content.length > MAX_SCRIPT) throw new ToolError('contenido inválido', 400);
    if (typeof overwrite !== 'boolean') throw new ToolError('overwrite inválido', 400);
    return { path: writableScript(path), content, overwrite };
  },
};

export const scriptAttach = {
  name: 'script_attach',
  access: 'write',
  description: 'Asigna un script .gd a un nodo de la escena abierta. Requiere aprobación en Godot.',
  validate(args) {
    onlyKeys(args, ['node_path', 'path']);
    return { node_path: nodePath(args.node_path), path: writableScript(args.path) };
  },
};
