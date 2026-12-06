@tool
extends VBoxContainer
## Panel del conector: estado de conexión y aprobaciones de escritura pendientes.

@onready var status_label: Label = $StatusLabel


func _ready() -> void:
	status_label.text = "Desconectado"


func set_connected(connected: bool) -> void:
	status_label.text = "Conectado" if connected else "Desconectado"
