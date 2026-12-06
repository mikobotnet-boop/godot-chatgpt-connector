import { createHash, timingSafeEqual } from 'node:crypto';

const digest = (value) => createHash('sha256').update(value, 'utf8').digest();

/** Comparación en tiempo constante. Hashear ambos lados evita filtrar la longitud. */
export function safeEqual(presented, expected) {
  if (typeof presented !== 'string' || typeof expected !== 'string' || expected.length === 0) {
    return false;
  }
  return timingSafeEqual(digest(presented), digest(expected));
}
