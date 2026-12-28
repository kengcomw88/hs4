import mysql from 'mysql2/promise';
import { getFirstEnv } from './env';

let pool: mysql.Pool | null = null;

export function getPool(): mysql.Pool {
  if (!pool) {
    const host = getFirstEnv(['DB_HS4_HOST', 'DB_HOST'], '127.0.0.1');
    const port = Number(getFirstEnv(['DB_HS4_PORT', 'DB_PORT'], '3306')) || 3306;
    const user = getFirstEnv(['DB_HS4_USER', 'DB_HS4_USERNAME', 'DB_USER'], 'root');
    const password = getFirstEnv(['DB_HS4_PASS', 'DB_HS4_PASSWORD', 'DB_PASS'], '');
    const database = getFirstEnv(['DB_HS4_NAME', 'DB_HS4_DB', 'DB_HS4_DATABASE', 'DB_NAME'], 'hs4_db');

    pool = mysql.createPool({
      host,
      port,
      user,
      password,
      database,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      charset: 'utf8mb4',
      namedPlaceholders: false,
    });
  }
  return pool;
}

export async function testDbConnection(): Promise<{ connected: boolean }> {
  try {
    const conn = await getPool().getConnection();
    await conn.ping();
    conn.release();
    return { connected: true };
  } catch (err) {
    console.error('[DB] Connection check failed:', err instanceof Error ? err.message : err);
    return { connected: false };
  }
}
