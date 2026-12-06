@tool
extends RefCounted
## Operaciones de escena. Escrituras mediante PackedScene y UndoRedo, nunca como texto .tscn.

static func handle(tool_name: String, args: Dictionary) -> Dictionary:
	match tool_name:
		"scene_get_tree":
			if not args.is_empty():
				return {"ok": false, "error": "no admite argumentos"}
			return _get_tree()
		"scene_add_node":
			return _add_node(args)
		_:
			return {"ok": false, "error": "no implementado: " + tool_name}


static func _get_tree() -> Dictionary:
	var root := EditorInterface.get_edited_scene_root()
	if root == null:
		return {"ok": false, "error": "no hay escena abierta"}
	return {"ok": true, "tree": _describe(root)}


static func _describe(node: Node) -> Dictionary:
	var children: Array = []
	for child in node.get_children():
		children.append(_describe(child))
	return {"name": node.name, "type": node.get_class(), "children": children}


const SHAPES := {"box": "BoxMesh", "sphere": "SphereMesh", "cylinder": "CylinderMesh", "capsule": "CapsuleMesh", "plane": "PlaneMesh"}


## Busca un nodo dentro de la escena abierta. Nunca sale de su raíz.
static func find_node(path: String) -> Node:
	var root := EditorInterface.get_edited_scene_root()
	if root == null or path.is_empty() or path.begins_with("/") or ".." in path.split("/") or path.contains("%"):
		return null
	return root if path == "." else root.get_node_or_null(NodePath(path))


static func _add_node(args: Dictionary) -> Dictionary:
	var root := EditorInterface.get_edited_scene_root()
	if root == null:
		return {"ok": false, "error": "no hay escena abierta"}
	var parent := find_node(str(args.get("parent_path", ".")))
	if parent == null:
		return {"ok": false, "error": "nodo padre no encontrado"}
	var type := str(args.get("type", ""))
	if not ClassDB.class_exists(type) or not ClassDB.is_parent_class(type, "Node") or not ClassDB.can_instantiate(type):
		return {"ok": false, "error": "tipo de nodo no válido: " + type}
	var shape := str(args.get("shape", ""))
	if not shape.is_empty() and (type != "MeshInstance3D" or not SHAPES.has(shape)):
		return {"ok": false, "error": "shape solo admite MeshInstance3D"}

	var node: Node = ClassDB.instantiate(type)
	node.name = str(args.get("name", type))
	if not shape.is_empty():
		node.set("mesh", ClassDB.instantiate(SHAPES[shape]))
	var pos: Variant = args.get("position")
	if typeof(pos) == TYPE_ARRAY and pos.size() == 3:
		if node is Node3D:
			node.position = Vector3(pos[0], pos[1], pos[2])
		elif node is Node2D or node is Control:
			node.set("position", Vector2(pos[0], pos[1]))

	var undo := EditorInterface.get_editor_undo_redo()
	undo.create_action("Conector: añadir nodo")
	undo.add_do_method(parent, "add_child", node, true)
	undo.add_do_method(node, "set_owner", root)
	undo.add_do_reference(node)
	undo.add_undo_method(parent, "remove_child", node)
	undo.commit_action()
	return {"ok": true, "path": str(root.get_path_to(node))}
