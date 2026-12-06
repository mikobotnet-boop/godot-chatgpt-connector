@tool
extends VBoxContainer
## Estado de conexión y aprobación humana de escrituras. Sin respuesta, la escritura se rechaza.

signal approval_decided(approved: bool)

@onready var status_label: Label = $StatusLabel
@onready var approval_box: VBoxContainer = $ApprovalBox
@onready var approval_text: Label = $ApprovalBox/Scroll/ApprovalText
@onready var approve_button: Button = $ApprovalBox/Buttons/Approve
@onready var deny_button: Button = $ApprovalBox/Buttons/Deny


func _ready() -> void:
	status_label.text = "Desconectado"
	approval_box.visible = false
	approve_button.pressed.connect(_on_approve)
	deny_button.pressed.connect(_on_deny)


func set_connected(connected: bool) -> void:
	status_label.text = "Conectado" if connected else "Desconectado"


func set_config_error(message: String) -> void:
	status_label.text = message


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
