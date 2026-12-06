@tool
extends RefCounted
## Operaciones de escena. Escrituras mediante PackedScene y UndoRedo, nunca como texto .tscn.

static func handle(tool_name: String, args: Dictionary) -> Dictionary:
	match tool_name:
		"scene_get_tree":
			if not args.is_empty():
				return {"ok": false, "error": "no admite argumentos"}
			return _get_tree()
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
