import { safeEqual } from '../security/crypto.js';

/**
 * Exige "Authorization: Bearer <token>" con comparación en tiempo constante.
 * TODO: reemplazar o complementar con OAuth para ChatGPT/Claude antes de producción.
 */
export function requireBearer(expected) {
  return (req, res, next) => {
    const header = req.headers.authorization ?? '';
    const presented = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!safeEqual(presented, expected)) {
      res.set('WWW-Authenticate', 'Bearer');
      return res.status(401).json({ error: 'no autorizado' });
    }
    next();
  };
}
