@tool
extends RefCounted
## Lectura y escritura de scripts GDScript.

static func handle(tool_name: String, args: Dictionary) -> Dictionary:
	match tool_name:
		"script_read":
			return _read(str(args.get("path", "")))
		_:
			return {"ok": false, "error": "no implementado: " + tool_name}


static func _read(path: String) -> Dictionary:
	if not path.begins_with("res://"):
		return {"ok": false, "error": "ruta fuera de res://"}
	if not FileAccess.file_exists(path):
		return {"ok": false, "error": "archivo no existe"}
	return {"ok": true, "content": FileAccess.get_file_as_string(path)}
