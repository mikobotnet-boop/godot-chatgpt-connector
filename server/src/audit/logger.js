/** Registro de llamadas. Nunca registra argumentos, contenido de escenas ni secretos. */
export function audit(event) {
  console.log(JSON.stringify({ at: new Date().toISOString(), ...event }));
}
