@tool
extends RefCounted
## Lectura de scripts. Toda ruta pasa por PathGuard antes de tocar el disco.

const PathGuard := preload("res://addons/chatgpt_connector/path_guard.gd")


static func handle(tool_name: String, args: Dictionary) -> Dictionary:
	match tool_name:
		"script_read":
			return _read(str(args.get("path", "")))
		_:
			return {"ok": false, "error": "no implementado: " + tool_name}


static func _read(path: String) -> Dictionary:
	var error := PathGuard.validate(path)
	if not error.is_empty():
		return {"ok": false, "error": error}
	if not FileAccess.file_exists(path):
		return {"ok": false, "error": "archivo no existe"}
	return {"ok": true, "content": FileAccess.get_file_as_string(path)}
