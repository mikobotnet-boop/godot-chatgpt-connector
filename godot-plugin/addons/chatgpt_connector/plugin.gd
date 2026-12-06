@tool
extends EditorPlugin
## Punto de entrada del plugin. Crea el dock, el cliente relay y el router de comandos.

const DOCK_SCENE := preload("res://addons/chatgpt_connector/ui/connector_dock.tscn")

var _dock: Control
var _relay: Node
var _router: RefCounted


func _enter_tree() -> void:
	_router = preload("res://addons/chatgpt_connector/command_router.gd").new()
	_relay = preload("res://addons/chatgpt_connector/relay_client.gd").new()
	_relay.command_received.connect(_router.dispatch)
	add_child(_relay)

	_dock = DOCK_SCENE.instantiate()
	# TODO(4.8): verificar la API de docks en beta5 (los editores de pantalla pasaron a docks).
	add_control_to_dock(DOCK_SLOT_RIGHT_UL, _dock)


func _exit_tree() -> void:
	if _dock:
		remove_control_from_docks(_dock)
		_dock.queue_free()
	if _relay:
		_relay.queue_free()
