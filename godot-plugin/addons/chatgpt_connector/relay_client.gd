@tool
extends Node
## Cliente WebSocket saliente hacia el relay. Reconecta con espera creciente.

signal command_received(command: Dictionary)
signal status_changed(connected: bool)

const RECONNECT_MIN := 1.0
const RECONNECT_MAX := 30.0

var relay_url: String = ""   # TODO: leer de configuración del plugin o variable de entorno
var session_token: String = ""

var _peer := WebSocketPeer.new()
var _connected := false
var _wait := RECONNECT_MIN
var _timer := 0.0


func _process(delta: float) -> void:
	if relay_url.is_empty():
		return
	_peer.poll()
	match _peer.get_ready_state():
		WebSocketPeer.STATE_OPEN:
			if not _connected:
				_connected = true
				_wait = RECONNECT_MIN
				status_changed.emit(true)
			while _peer.get_available_packet_count() > 0:
				_handle_packet(_peer.get_packet().get_string_from_utf8())
		WebSocketPeer.STATE_CLOSED:
			if _connected:
				_connected = false
				status_changed.emit(false)
			_timer -= delta
			if _timer <= 0.0:
				_connect()
				_timer = _wait
				_wait = min(_wait * 2.0, RECONNECT_MAX)


func send_result(request_id: String, ok: bool, payload: Dictionary) -> void:
	if not _connected:
		return
	var msg := {"id": request_id, "ok": ok, "payload": payload}
	_peer.send_text(JSON.stringify(msg))


func _connect() -> void:
	_peer = WebSocketPeer.new()
	var headers := PackedStringArray(["Authorization: Bearer " + session_token])
	_peer.handshake_headers = headers
	_peer.connect_to_url(relay_url)


func _handle_packet(text: String) -> void:
	var parsed = JSON.parse_string(text)
	if typeof(parsed) != TYPE_DICTIONARY:
		push_warning("chatgpt_connector: mensaje relay no válido")
		return
	command_received.emit(parsed)
