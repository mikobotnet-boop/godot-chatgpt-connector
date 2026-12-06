@tool
extends RefCounted
## Valida cada comando contra permissions.json y lo envía al handler correspondiente.

const HANDLERS := {
	"project": preload("res://addons/chatgpt_connector/handlers/project_handler.gd"),
	"scene": preload("res://addons/chatgpt_connector/handlers/scene_handler.gd"),
	"script": preload("res://addons/chatgpt_connector/handlers/script_handler.gd"),
}

## Se carga desde la copia de config/permissions.json incluida en el proyecto.
var permissions: Dictionary = {}


func dispatch(command: Dictionary) -> void:
	var tool_name: String = str(command.get("tool", ""))
	var args: Dictionary = command.get("args", {})
	var request_id: String = str(command.get("id", ""))

	var rule: Dictionary = permissions.get(tool_name, {})
	if rule.is_empty():
		_reply(request_id, false, {"error": "herramienta no permitida: " + tool_name})
		return

	# TODO: si rule.access == "write", pedir aprobación en el dock antes de ejecutar.
	var domain := tool_name.split("_")[0]
	if not HANDLERS.has(domain):
		_reply(request_id, false, {"error": "dominio desconocido: " + domain})
		return

	var result: Dictionary = HANDLERS[domain].handle(tool_name, args)
	_reply(request_id, result.get("ok", false), result)


func _reply(request_id: String, ok: bool, payload: Dictionary) -> void:
	# TODO: conectar con relay_client.send_result a través de plugin.gd.
	print("[chatgpt_connector] ", request_id, " ok=", ok, " ", payload)
