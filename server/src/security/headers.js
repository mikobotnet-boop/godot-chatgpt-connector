/** Cabeceras defensivas. Los documentos OAuth del SDK gestionan CORS por separado. */
export function securityHeaders(req, res, next) {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': 'no-store',
  });
  const isMetadata = req.path.startsWith('/.well-known/oauth-');
  // El formulario OAuth puede enviarse desde el origen del cliente registrado.
  // La validación específica y vinculada al consentimiento se realiza en oauth.consent.
  const isConsentSubmission = req.method === 'POST' && req.path === '/oauth/consent';
  const sameOrigin = req.headers.origin === `${req.protocol}://${req.get('host')}`;
  if (req.headers.origin && !isMetadata && !isConsentSubmission && !sameOrigin) {
    return res.status(403).json({ error: 'origen no permitido' });
  }
  next();
}
