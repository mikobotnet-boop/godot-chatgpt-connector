/** Cabeceras defensivas. Los documentos OAuth del SDK gestionan CORS por separado. */
export function securityHeaders(req, res, next) {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': 'no-store',
  });
  const isMetadata = req.path.startsWith('/.well-known/oauth-');
  if (req.headers.origin && !isMetadata) {
    return res.status(403).json({ error: 'origen no permitido' });
  }
  next();
}
