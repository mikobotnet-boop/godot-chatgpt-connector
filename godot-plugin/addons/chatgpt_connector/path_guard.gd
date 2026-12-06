@tool
extends RefCounted
## Validación de rutas res:// en el lado del plugin. Debe reflejar server/src/security/paths.js.

const PREFIX := "res://"
const SENSITIVE_EXTENSIONS := [".key", ".pem", ".p12", ".pfx", ".keystore", ".jks", ".token"]
## Carpetas internas y archivos de Godot/Git que pueden contener credenciales.
const SENSITIVE_NAMES := [".git", ".godot", "export_presets.cfg", "export_credentials.cfg"]


## Devuelve "" si la ruta es válida, o un mensaje de error.
static func validate(path: String) -> String:
	if path.is_empty() or path.length() > 512:
		return "ruta inválida"
	if not path.begins_with(PREFIX):
		return "la ruta debe empezar por res://"
	var rel := path.trim_prefix(PREFIX)
	if rel.is_empty() or rel.begins_with("/") or rel.contains("\\") or rel.contains(":"):
		return "ruta inválida"
	for i in rel.length():
		if rel.unicode_at(i) < 32:
			return "ruta inválida"
	var segments := rel.split("/")
	for seg in segments:
		if seg.is_empty() or seg == "." or seg == ".." or seg.ends_with(".") or seg.ends_with(" "):
			return "segmentos de ruta no permitidos"
	for seg in segments:
		if _is_sensitive(seg):
			return "archivo sensible no permitido"
	return ""


static func _is_sensitive(segment: String) -> bool:
	var s := segment.to_lower()
	if s in SENSITIVE_NAMES:
		return true
	if s == ".env" or s.begins_with(".env."):
		return true
	for ext in SENSITIVE_EXTENSIONS:
		if s.ends_with(ext):
			return true
	return s == "id_rsa" or s.begins_with("id_rsa") or s.begins_with("credentials") or s.begins_with("secret")
