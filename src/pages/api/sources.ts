import type { APIRoute } from 'astro';
import { getSourceStatuses } from '@/lib/providers';

export const GET: APIRoute = async () => {
  return new Response(JSON.stringify({ sources: getSourceStatuses() }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
