@tool
extends RefCounted
## Validación de rutas res:// en el lado del plugin. Debe reflejar server/src/security/paths.js.

const PREFIX := "res://"
const SENSITIVE_EXTENSIONS := [".key", ".pem", ".p12", ".pfx", ".keystore", ".jks"]


## Devuelve "" si la ruta es válida, o un mensaje de error.
static func validate(path: String) -> String:
	if path.is_empty() or path.length() > 512:
		return "ruta inválida"
	if not path.begins_with(PREFIX):
		return "la ruta debe empezar por res://"
	var rel := path.trim_prefix(PREFIX)
	if rel.is_empty() or rel.begins_with("/") or rel.contains("\\") or rel.contains("\u0000"):
		return "ruta inválida"
	var segments := rel.split("/")
	for seg in segments:
		if seg.is_empty() or seg == "." or seg == "..":
			return "segmentos de ruta no permitidos"
	for seg in segments:
		if _is_sensitive(seg):
			return "archivo sensible no permitido"
	return ""


static func _is_sensitive(segment: String) -> bool:
	var s := segment.to_lower()
	if s == ".env" or s.begins_with(".env."):
		return true
	for ext in SENSITIVE_EXTENSIONS:
		if s.ends_with(ext):
			return true
	return s == "id_rsa" or s.begins_with("id_rsa") or s.begins_with("credentials") or s.begins_with("secret")
