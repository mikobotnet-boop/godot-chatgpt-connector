@tool
extends RefCounted
## Valida cada comando contra permisos locales, pide aprobación humana para escrituras y despacha.

signal result_ready(request_id: String, ok: bool, payload: Dictionary)

const PERMISSIONS_PATH := "res://addons/chatgpt_connector/permissions.json"
const APPROVAL_TIMEOUT_SEC := 60.0
const HANDLERS := {
	"project": preload("res://addons/chatgpt_connector/handlers/project_handler.gd"),
	"scene": preload("res://addons/chatgpt_connector/handlers/scene_handler.gd"),
	"script": preload("res://addons/chatgpt_connector/handlers/script_handler.gd"),
}

var _permissions: Dictionary = {}
var _host: Node
var _dock: Control
var _awaiting_approval := false


func setup(host: Node, dock: Control) -> void:
	_host = host
	_dock = dock


## Carga permisos. Falla cerrado: sin archivo válido no se ejecuta nada.
func load_permissions(path: String = PERMISSIONS_PATH) -> bool:
	_permissions = {}
	if not FileAccess.file_exists(path):
		return false
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
	if typeof(parsed) != TYPE_DICTIONARY:
		return false
	for tool in parsed:
		var rule: Variant = parsed[tool]
		if typeof(rule) != TYPE_DICTIONARY:
			continue
		var access := str(rule.get("access", ""))
		if access != "read" and access != "write":
			continue
		_permissions[tool] = {
			"access": access,
			"requires_approval": access == "write" or rule.get("requires_approval", false) == true,
		}
	return true


## Si se pierde la conexión, una escritura pendiente se rechaza: el servidor ya la dio por fallida.
func on_connection_changed(connected: bool) -> void:
	if not connected and _awaiting_approval:
		_dock.deny_pending()


func dispatch(command: Dictionary) -> void:
	var id := str(command.get("id", ""))
	var tool := str(command.get("tool", ""))
	var args: Variant = command.get("args", {})

	if id.is_empty() or tool.is_empty() or typeof(args) != TYPE_DICTIONARY:
		_finish(id, false, {"error": "comando inválido"})
		return

	var rule: Dictionary = _permissions.get(tool, {})
	if rule.is_empty():
		_finish(id, false, {"error": "herramienta no permitida"})
		return

	var domain := tool.get_slice("_", 0)
	if not HANDLERS.has(domain):
		_finish(id, false, {"error": "dominio sin manejador"})
		return

	if rule.get("requires_approval", true):
		var approved := await _request_approval(tool, args)
		if not approved:
			_finish(id, false, {"error": "rechazado o sin respuesta del usuario"})
			return

	var result: Dictionary = HANDLERS[domain].handle(tool, args)
	_finish(id, result.get("ok", false), result)


func _finish(id: String, ok: bool, payload: Dictionary) -> void:
	result_ready.emit(id, ok, payload)


## Espera la decisión humana en el dock. Por defecto deniega: sin respuesta en el tiempo límite, rechaza.
func _request_approval(tool: String, args: Dictionary) -> bool:
	if _awaiting_approval or _dock == null or _host == null:
		return false
	_awaiting_approval = true

	var state := {"decided": false, "approved": false}
	var on_decided := func(approved: bool) -> void:
		state["decided"] = true
		state["approved"] = approved
	_dock.approval_decided.connect(on_decided)
	_dock.show_approval(tool, JSON.stringify(args))

	var deadline := Time.get_ticks_msec() + int(APPROVAL_TIMEOUT_SEC * 1000.0)
	while not state["decided"] and Time.get_ticks_msec() < deadline:
		await _host.get_tree().process_frame

	if _dock.approval_decided.is_connected(on_decided):
		_dock.approval_decided.disconnect(on_decided)
	_dock.hide_approval()
	_awaiting_approval = false
	return state["approved"]
