/** Cabeceras defensivas y rechazo de peticiones desde navegadores (Origin). */
export function securityHeaders(req, res, next) {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': 'no-store',
  });
  if (req.headers.origin) {
    return res.status(403).json({ error: 'origen no permitido' });
  }
  next();
}
