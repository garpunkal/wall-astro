import type { APIRoute } from 'astro';
import { isAllowedMediaUrl, sanitizeFilename, USER_AGENT } from '@/lib/utils';

export const GET: APIRoute = async ({ url }) => {
  const targetUrl = url.searchParams.get('url') || '';
  const requestedName = url.searchParams.get('filename') || 'wallpaper.jpg';

  if (!targetUrl || !isAllowedMediaUrl(targetUrl)) {
    return new Response('Invalid or disallowed download URL', { status: 400 });
  }

  try {
    const upstream = await fetch(targetUrl, {
      headers: {
        'User-Agent': USER_AGENT,
      },
      redirect: 'follow',
    });

    if (!upstream.ok || !upstream.body) {
      return new Response(`Upstream download failed (${upstream.status})`, { status: 502 });
    }

    const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
    const contentLength = upstream.headers.get('content-length');
    const safeFilename = sanitizeFilename(requestedName) || 'wallpaper.jpg';

    const headers: Record<string, string> = {
      'Content-Type': contentType,
      'Content-Disposition': `attachment; filename="${safeFilename}"`,
      'Cache-Control': 'private, max-age=3600',
    };
    if (contentLength) {
      headers['Content-Length'] = contentLength;
    }

    return new Response(upstream.body, {
      status: 200,
      headers,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Download failed';
    return new Response(message, { status: 502 });
  }
};
