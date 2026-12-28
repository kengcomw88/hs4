import type { APIRoute } from 'astro';
import { clearSessionCookie } from '../../../lib/auth';
import { jsonOk } from '../../../lib/api';

export const POST: APIRoute = async ({ cookies }) => {
  clearSessionCookie(cookies);
  return jsonOk({ loggedOut: true });
};
