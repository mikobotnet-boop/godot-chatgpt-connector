@tool
extends EditorPlugin
## Punto de entrada. En Android, las credenciales se introducen en el dock y solo viven en memoria.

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
	_dock.connection_requested.connect(_on_connection_requested)
	_dock.disconnect_requested.connect(_on_disconnect_requested)

	# Se conserva la API de dock existente para no introducir un cambio de editor innecesario.
	add_control_to_dock(DOCK_SLOT_RIGHT_UL, _dock)

	# En escritorio se mantiene la compatibilidad con la configuración por entorno.
	# En Android, si no hay variables de entorno, se utiliza el formulario del dock.
	if _relay.configure_from_environment():
		_dock.set_connecting()
		_relay.start()
	else:
		_dock.set_config_error("Introduce la URL del relay y el token para conectar.")


func _on_connection_requested(url: String, token: String) -> void:
	if not _relay.configure(url, token):
		_dock.set_config_error("No se pudo validar la URL o el token. Comprueba los datos.")
		return
	_dock.set_connecting()
	_relay.start()


func _on_disconnect_requested() -> void:
	_relay.stop()
	_dock.set_connected(false)


func _exit_tree() -> void:
	if _relay:
		_relay.stop()
	if _dock:
		remove_control_from_docks(_dock)
		_dock.queue_free()
