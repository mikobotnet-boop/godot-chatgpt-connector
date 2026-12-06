import { ToolError } from '../../security/errors.js';

export const godotGetSceneTree = {
  name: 'scene_get_tree',
  access: 'read',
  description: 'Devuelve el árbol de nodos de la escena abierta en el editor de Godot.',
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  validate(args) {
    if (Object.keys(args).length > 0) throw new ToolError('no admite argumentos', 400);
    return {};
  },
};
