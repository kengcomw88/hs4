import type { APIRoute } from 'astro';
import { testDbConnection } from '../../lib/db';
import { jsonOk } from '../../lib/api';

export const GET: APIRoute = async () => {
  const db = await testDbConnection();
  return jsonOk(
    {
      service: 'HS4 Health Standards REST API',
      version: '2.0.0',
      status: db.connected ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
    },
    db.connected ? 200 : 503
  );
};
