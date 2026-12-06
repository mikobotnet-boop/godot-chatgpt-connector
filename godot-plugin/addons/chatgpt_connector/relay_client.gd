@tool
extends Node
## Cliente WebSocket saliente. Exige WSS y mantiene el token solo en memoria.

signal command_received(command: Dictionary)
signal status_changed(connected: bool)

const RECONNECT_MIN := 1.0
const RECONNECT_MAX := 30.0
const MAX_MESSAGE_BYTES := 256 * 1024
const MIN_TOKEN_LENGTH := 32
const ENV_URL := "CHATGPT_CONNECTOR_URL"
const ENV_TOKEN := "CHATGPT_CONNECTOR_TOKEN"
const ENV_ALLOW_INSECURE := "CHATGPT_CONNECTOR_ALLOW_INSECURE"

var relay_url := ""
var _token := ""
var _enabled := false
var _peer: WebSocketPeer = null
var _connected := false
var _retry_timer := 0.0
var _retry_delay := RECONNECT_MIN


## Configuración introducida desde el dock. No se escribe en disco ni en ProjectSettings.
func configure(url: String, token: String) -> bool:
	relay_url = url.strip_edges()
	_token = token.strip_edges()
	if _token.length() < MIN_TOKEN_LENGTH:
		push_error("chatgpt_connector: token ausente o demasiado corto.")
		_token = ""
		return false
	if not is_secure_url(relay_url):
		push_error("chatgpt_connector: se requiere una URL wss:// válida.")
		_token = ""
		return false
	return true


## Compatibilidad con instalaciones de escritorio que ya usan variables de entorno.
func configure_from_environment() -> bool:
	var url := OS.get_environment(ENV_URL).strip_edges()
	var token := OS.get_environment(ENV_TOKEN).strip_edges()
	if url.is_empty() and token.is_empty():
		return false
	return configure(url, token)


static func is_secure_url(url: String) -> bool:
	if url.begins_with("wss://"):
		return true
	# Solo permite HTTP sin TLS en localhost cuando se habilita explícitamente.
	var regex := RegEx.create_from_string("^ws://(127\\.0\\.0\\.1|localhost)(:[0-9]{1,5})?(/[^@]*)?$")
	return regex.search(url) != null and OS.get_environment(ENV_ALLOW_INSECURE) == "true"


func start() -> void:
	if _token.length() < MIN_TOKEN_LENGTH or not is_secure_url(relay_url):
		push_error("chatgpt_connector: configura una URL y un token válidos antes de conectar.")
		return
	_enabled = true
	_retry_timer = 0.0


func stop() -> void:
	_enabled = false
	if _peer != null:
		_peer.close(1000, "stop")
	_peer = null
	_token = ""
	if _connected:
		_connected = false
		status_changed.emit(false)


func _process(delta: float) -> void:
	if not _enabled:
		return
	if _peer == null:
		_retry_timer -= delta
		if _retry_timer <= 0.0:
			_open()
		return

	_peer.poll()
	match _peer.get_ready_state():
		WebSocketPeer.STATE_OPEN:
			if not _connected:
				_connected = true
				_retry_delay = RECONNECT_MIN
				status_changed.emit(true)
			while _peer.get_available_packet_count() > 0:
				var packet := _peer.get_packet()
				if packet.size() > MAX_MESSAGE_BYTES:
					push_warning("chatgpt_connector: mensaje demasiado grande descartado.")
					continue
				_handle_text(packet.get_string_from_utf8())
		WebSocketPeer.STATE_CLOSED:
			_on_closed()


func send_result(request_id: String, ok: bool, payload: Dictionary) -> void:
	if not _connected or _peer == null:
		return
	var text := JSON.stringify({"id": request_id, "ok": ok, "payload": payload})
	if text.to_utf8_buffer().size() > MAX_MESSAGE_BYTES:
		text = JSON.stringify({"id": request_id, "ok": false, "payload": {"error": "respuesta demasiado grande"}})
	_peer.send_text(text)


func _open() -> void:
	_peer = WebSocketPeer.new()
	_peer.handshake_headers = PackedStringArray(["Authorization: Bearer " + _token])
	_peer.inbound_buffer_size = MAX_MESSAGE_BYTES
	if _peer.connect_to_url(relay_url) != OK:
		_on_closed()


func _on_closed() -> void:
	if _connected:
		_connected = false
		status_changed.emit(false)
	_peer = null
	if not _enabled:
		return
	_retry_timer = _retry_delay
	_retry_delay = min(_retry_delay * 2.0, RECONNECT_MAX)


func _handle_text(text: String) -> void:
	var parsed: Variant = JSON.parse_string(text)
	if typeof(parsed) != TYPE_DICTIONARY:
		push_warning("chatgpt_connector: mensaje no válido descartado.")
		return
	command_received.emit(parsed)
