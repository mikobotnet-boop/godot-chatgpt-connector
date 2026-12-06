/** Registro de llamadas. No guarda contenido completo de escenas ni secretos. */
export function audit(event) {
  const line = JSON.stringify({ at: new Date().toISOString(), ...event });
  console.log(line);
}
