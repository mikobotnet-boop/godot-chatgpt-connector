/** Ventana fija por IP. En Render se confía únicamente en el proxy inmediato configurado por la plataforma. */
export function createRateLimiter({ windowMs = 60_000, max = 60 } = {}) {
  const hits = new Map();
  return (req, res, next) => {
    const key = req.ip ?? req.socket.remoteAddress ?? 'unknown';
    const now = Date.now();
    if (hits.size > 10_000) {
      for (const [ip, entry] of hits) if (now - entry.start >= windowMs) hits.delete(ip);
      if (hits.size > 10_000) hits.clear();
    }
    const entry = hits.get(key) ?? { count: 0, start: now };
    if (now - entry.start >= windowMs) {
      entry.count = 0;
      entry.start = now;
    }
    entry.count += 1;
    hits.set(key, entry);
    if (entry.count > max) {
      res.set('Retry-After', String(Math.ceil(windowMs / 1000)));
      return res.status(429).json({ error: 'demasiadas solicitudes' });
    }
    next();
  };
}
