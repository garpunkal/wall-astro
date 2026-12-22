import type { APIRoute } from 'astro';
import { getWallpaperDetail, isValidSource } from '@/lib/providers';

export const GET: APIRoute = async ({ params }) => {
  const source = (params.source || '').toLowerCase();
  const id = (params.id || '').trim();

  if (!isValidSource(source) || !id) {
    return new Response(JSON.stringify({ error: 'Invalid wallpaper source or id' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  try {
    const detail = await getWallpaperDetail(source, id);
    if (!detail) {
      return new Response(JSON.stringify({ error: 'Wallpaper not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      });
    }

    return new Response(JSON.stringify(detail), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=3600, stale-while-revalidate=7200',
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load wallpaper details';
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }
};
