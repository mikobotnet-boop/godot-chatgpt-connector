@tool
extends RefCounted
## Lectura de scripts. Toda ruta pasa por PathGuard antes de tocar el disco.

const PathGuard := preload("res://addons/chatgpt_connector/path_guard.gd")
const SceneHandler := preload("res://addons/chatgpt_connector/handlers/scene_handler.gd")


static func handle(tool_name: String, args: Dictionary) -> Dictionary:
	match tool_name:
		"script_read":
			return _read(str(args.get("path", "")))
		"script_write":
			return _write(str(args.get("path", "")), str(args.get("content", "")), args.get("overwrite", false) == true)
		"script_attach":
			return _attach(str(args.get("node_path", "")), str(args.get("path", "")))
		_:
			return {"ok": false, "error": "no implementado: " + tool_name}


static func _read(path: String) -> Dictionary:
	var error := PathGuard.validate(path)
	if not error.is_empty():
		return {"ok": false, "error": error}
	if not FileAccess.file_exists(path):
		return {"ok": false, "error": "archivo no existe"}
	return {"ok": true, "content": FileAccess.get_file_as_string(path)}


## Solo scripts .gd fuera de addons/: la IA no puede cambiar el conector ni sus permisos.
static func _check_writable(path: String) -> String:
	var error := PathGuard.validate(path)
	if not error.is_empty():
		return error
	var lower := path.to_lower()
	if not lower.ends_with(".gd") or lower.begins_with("res://addons/"):
		return "solo se permiten scripts .gd fuera de res://addons/"
	return ""


static func _write(path: String, content: String, overwrite: bool) -> Dictionary:
	var error := _check_writable(path)
	if not error.is_empty():
		return {"ok": false, "error": error}
	if FileAccess.file_exists(path) and not overwrite:
		return {"ok": false, "error": "el archivo ya existe; usa overwrite"}
	if DirAccess.make_dir_recursive_absolute(path.get_base_dir()) != OK:
		return {"ok": false, "error": "no se pudo crear la carpeta"}
	var file := FileAccess.open(path, FileAccess.WRITE)
	if file == null:
		return {"ok": false, "error": "no se pudo escribir el archivo"}
	file.store_string(content)
	file.close()
	EditorInterface.get_resource_filesystem().scan()
	return {"ok": true, "path": path}


static func _attach(node_path: String, path: String) -> Dictionary:
	var error := _check_writable(path)
	if not error.is_empty():
		return {"ok": false, "error": error}
	var node := SceneHandler.find_node(node_path)
	if node == null:
		return {"ok": false, "error": "nodo no encontrado"}
	if not FileAccess.file_exists(path):
		return {"ok": false, "error": "archivo no existe"}
	var script := ResourceLoader.load(path, "", ResourceLoader.CACHE_MODE_REPLACE) as Script
	if script == null or script.get_instance_base_type().is_empty() or not node.is_class(script.get_instance_base_type()):
		return {"ok": false, "error": "el script tiene errores o no es compatible con el nodo"}
	var undo := EditorInterface.get_editor_undo_redo()
	undo.create_action("Conector: asignar script")
	undo.add_do_method(node, "set_script", script)
	undo.add_undo_method(node, "set_script", node.get_script())
	undo.commit_action()
	return {"ok": true, "node_path": node_path, "script": path}
