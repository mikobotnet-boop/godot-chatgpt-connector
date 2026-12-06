import { godotGetSceneTree } from './godot_get_scene_tree.js';
import { githubCreatePr } from './github_create_pr.js';

/** Registro de herramientas. Cada una declara su acceso y se valida contra permissions.json. */
export function loadTools() {
  return [godotGetSceneTree, githubCreatePr];
}
