import { godotGetSceneTree } from './godot_get_scene_tree.js';
import { githubCreatePr } from './github_create_pr.js';
import { sceneAddNode, scriptRead, scriptWrite, scriptAttach } from './godot_editor_tools.js';

export function buildRegistry() {
  return new Map([godotGetSceneTree, githubCreatePr, sceneAddNode, scriptRead, scriptWrite, scriptAttach].map((tool) => [tool.name, tool]));
}

/** Falla al arrancar si una herramienta no está declarada o su acceso no coincide con permissions.json. */
export function assertRegistryMatchesPermissions(registry, permissions) {
  for (const [name, tool] of registry) {
    const rule = permissions.get(name);
    if (!rule) throw new Error(`herramienta ${name} sin permisos declarados`);
    if (rule.access !== tool.access) throw new Error(`acceso de ${name} no coincide con permissions.json`);
  }
}
