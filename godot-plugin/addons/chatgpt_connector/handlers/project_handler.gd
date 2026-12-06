@tool
extends RefCounted
## Información del proyecto. Lee project.godot del disco y valores del editor en vivo.

static func handle(tool_name: String, args: Dictionary) -> Dictionary:
	match tool_name:
		"project_get_info":
			return {
				"ok": true,
				"name": ProjectSettings.get_setting("application/config/name", ""),
				"godot_version": Engine.get_version_info().get("string", ""),
			}
		_:
			return {"ok": false, "error": "no implementado: " + tool_name}
