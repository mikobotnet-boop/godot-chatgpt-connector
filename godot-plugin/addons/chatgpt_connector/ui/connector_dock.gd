@tool
extends VBoxContainer
## Configuración temporal del relay y aprobación humana de escrituras.

signal approval_decided(approved: bool)
signal connection_requested(url: String, token: String)
signal disconnect_requested()

@onready var status_label: Label = $StatusLabel
@onready var server_url_input: LineEdit = $ConnectionBox/ServerUrl
@onready var token_input: LineEdit = $ConnectionBox/TokenInput
@onready var connect_button: Button = $ConnectionBox/ConnectButton
@onready var disconnect_button: Button = $ConnectionBox/DisconnectButton
@onready var approval_box: VBoxContainer = $ApprovalBox
@onready var approval_text: Label = $ApprovalBox/Scroll/ApprovalText
@onready var approve_button: Button = $ApprovalBox/Buttons/Approve
@onready var deny_button: Button = $ApprovalBox/Buttons/Deny


func _ready() -> void:
	status_label.text = "Desconectado"
	approval_box.visible = false
	connect_button.pressed.connect(_on_connect_pressed)
	disconnect_button.pressed.connect(_on_disconnect_pressed)
	approve_button.pressed.connect(_on_approve)
	deny_button.pressed.connect(_on_deny)


func set_connected(connected: bool) -> void:
	status_label.text = "Conectado" if connected else "Desconectado"
	connect_button.disabled = connected
	disconnect_button.disabled = not connected


func set_connecting() -> void:
	status_label.text = "Conectando…"
	connect_button.disabled = true
	disconnect_button.disabled = false


func set_config_error(message: String) -> void:
	status_label.text = message
	connect_button.disabled = false
	disconnect_button.disabled = true


func _on_connect_pressed() -> void:
	var url := server_url_input.text.strip_edges()
	var token := token_input.text.strip_edges()
	token_input.clear()
	if url.is_empty() or token.is_empty():
		set_config_error("Introduce la URL y el token.")
		return
	set_connecting()
	connection_requested.emit(url, token)


func _on_disconnect_pressed() -> void:
	disconnect_requested.emit()
	set_connected(false)


func show_approval(tool_name: String, args_json: String) -> void:
	approval_text.text = "La IA solicita la escritura '%s' con: %s" % [tool_name, args_json]
	approval_box.visible = true


func deny_pending() -> void:
	_on_deny()


func hide_approval() -> void:
	approval_box.visible = false


func _on_approve() -> void:
	hide_approval()
	approval_decided.emit(true)


func _on_deny() -> void:
	hide_approval()
	approval_decided.emit(false)
