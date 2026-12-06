import { Pool } from 'pg';

export function createRefreshTokenStore({ connectionString = process.env.DATABASE_URL, pool } = {}) {
  if (!pool && !connectionString) throw new Error('DATABASE_URL es obligatorio para persistir refresh tokens.');

  const db = pool ?? new Pool({
    connectionString,
    ssl: { rejectUnauthorized: false },
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });

  let initialized = false;
  async function initialize() {
    if (initialized) return;
    await db.query(`
      CREATE TABLE IF NOT EXISTS oauth_refresh_tokens (
        token_hash CHAR(64) PRIMARY KEY,
        family_id CHAR(32) NOT NULL,
        client_id TEXT NOT NULL,
        subject TEXT NOT NULL,
        email TEXT NOT NULL,
        scopes JSONB NOT NULL,
        resource TEXT NOT NULL,
        expires_at TIMESTAMPTZ NOT NULL,
        consumed_at TIMESTAMPTZ,
        revoked_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await db.query('CREATE INDEX IF NOT EXISTS oauth_refresh_tokens_family_idx ON oauth_refresh_tokens (family_id)');
    await db.query('CREATE INDEX IF NOT EXISTS oauth_refresh_tokens_expiry_idx ON oauth_refresh_tokens (expires_at)');
    initialized = true;
  }

  async function create(record) {
    await initialize();
    await db.query(
      `INSERT INTO oauth_refresh_tokens
       (token_hash, family_id, client_id, subject, email, scopes, resource, expires_at)
       VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8)`,
      [record.tokenHash, record.familyId, record.clientId, record.subject, record.email,
        JSON.stringify(record.scopes), record.resource, record.expiresAt],
    );
  }

  async function rotate({ tokenHash, nextTokenHash, clientId, expiresAt }) {
    await initialize();
    const connection = await db.connect();
    try {
      await connection.query('BEGIN');
      const result = await connection.query(
        'SELECT * FROM oauth_refresh_tokens WHERE token_hash = $1 FOR UPDATE',
        [tokenHash],
      );
      const current = result.rows[0];
      if (!current) {
        await connection.query('ROLLBACK');
        return { status: 'invalid' };
      }
      if (current.consumed_at) {
        await connection.query(
          'UPDATE oauth_refresh_tokens SET revoked_at = COALESCE(revoked_at, NOW()) WHERE family_id = $1',
          [current.family_id],
        );
        await connection.query('COMMIT');
        return { status: 'reused' };
      }
      if (current.revoked_at || new Date(current.expires_at).getTime() <= Date.now() ||
          current.client_id !== clientId) {
        await connection.query('ROLLBACK');
        return { status: 'invalid' };
      }
      await connection.query(
        'UPDATE oauth_refresh_tokens SET consumed_at = NOW(), replaced_by_hash = $2 WHERE token_hash = $1',
        [tokenHash, nextTokenHash],
      ).catch(async (error) => {
        // Older installations are upgraded safely if the replacement column is absent.
        if (error.code !== '42703') throw error;
        await connection.query(
          'ALTER TABLE oauth_refresh_tokens ADD COLUMN IF NOT EXISTS replaced_by_hash CHAR(64)',
        );
        await connection.query(
          'UPDATE oauth_refresh_tokens SET consumed_at = NOW(), replaced_by_hash = $2 WHERE token_hash = $1',
          [tokenHash, nextTokenHash],
        );
      });
      await connection.query(
        `INSERT INTO oauth_refresh_tokens
         (token_hash, family_id, client_id, subject, email, scopes, resource, expires_at)
         VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8)`,
        [nextTokenHash, current.family_id, current.client_id, current.subject, current.email,
          JSON.stringify(current.scopes), current.resource, expiresAt],
      );
      await connection.query('COMMIT');
      return {
        status: 'rotated',
        record: {
          clientId: current.client_id,
          subject: current.subject,
          email: current.email,
          scopes: current.scopes,
          resource: current.resource,
        },
      };
    } catch (error) {
      await connection.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      connection.release();
    }
  }

  async function revoke(tokenHash, clientId) {
    await initialize();
    const result = await db.query(
      'UPDATE oauth_refresh_tokens SET revoked_at = NOW() WHERE token_hash = $1 AND client_id = $2 AND revoked_at IS NULL RETURNING family_id',
      [tokenHash, clientId],
    );
    if (result.rowCount) {
      await db.query(
        'UPDATE oauth_refresh_tokens SET revoked_at = COALESCE(revoked_at, NOW()) WHERE family_id = $1',
        [result.rows[0].family_id],
      );
    }
  }

  return { initialize, create, rotate, revoke, close: () => db.end() };
}
