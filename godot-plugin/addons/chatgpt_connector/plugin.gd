@tool
extends EditorPlugin
## Punto de entrada. Configuración solo desde variables de entorno del sistema, nunca desde el proyecto.

const DOCK_SCENE := preload("res://addons/chatgpt_connector/ui/connector_dock.tscn")
const RelayClientScript := preload("res://addons/chatgpt_connector/relay_client.gd")
const CommandRouterScript := preload("res://addons/chatgpt_connector/command_router.gd")

var _dock: Control
var _relay: Node
var _router: RefCounted


func _enter_tree() -> void:
	_dock = DOCK_SCENE.instantiate()
	_relay = RelayClientScript.new()
	add_child(_relay)

	_router = CommandRouterScript.new()
	_router.setup(self, _dock)
	if not _router.load_permissions():
		push_error("chatgpt_connector: permisos no cargados; todas las herramientas están denegadas.")

	_router.result_ready.connect(_relay.send_result)
	_relay.command_received.connect(_router.dispatch)
	_relay.status_changed.connect(_dock.set_connected)
	_relay.status_changed.connect(_router.on_connection_changed)

	# TODO(4.8): verificar la API de docks en beta5 (los editores de pantalla pasaron a docks).
	add_control_to_dock(DOCK_SLOT_RIGHT_UL, _dock)

	if _relay.configure_from_environment():
		_relay.start()
	else:
		_dock.set_config_error("Define CHATGPT_CONNECTOR_URL y CHATGPT_CONNECTOR_TOKEN en el sistema.")


func _exit_tree() -> void:
	if _relay:
		_relay.stop()
	if _dock:
		remove_control_from_docks(_dock)
		_dock.queue_free()
