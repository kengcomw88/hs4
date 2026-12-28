import type { APIRoute } from 'astro';
import { getVerifiedSession } from '../../../lib/auth';
import { jsonOk } from '../../../lib/api';

export const GET: APIRoute = async ({ cookies }) => {
  const user = await getVerifiedSession(cookies);
  return jsonOk({ authenticated: Boolean(user), user });
};
