import type { APIRoute } from 'astro';
import { searchWallpapers } from '@/lib/providers';
import { parseSearchParams } from '@/lib/query';

export const GET: APIRoute = async ({ url }) => {
  try {
    const params = parseSearchParams(url.searchParams);
    const result = await searchWallpapers(params);
    const cacheHeader =
      params.sort === 'random' && !params.seed
        ? 'no-store'
        : 'public, max-age=120, stale-while-revalidate=300';

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': cacheHeader,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to fetch wallpapers';
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }
};
