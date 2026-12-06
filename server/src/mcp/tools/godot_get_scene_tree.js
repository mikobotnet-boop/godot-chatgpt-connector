export const godotGetSceneTree = {
  name: 'scene_get_tree',
  access: 'read',
  description: 'Devuelve el árbol de nodos de la escena abierta en el editor de Godot.',
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  async handler({ relay }) {
    return relay.send('scene_get_tree', {});
  },
};
