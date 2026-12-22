import type { APIRoute } from 'astro';
import sharp from 'sharp';
import { TtlCache } from '@/lib/cache';
import { isAllowedMediaUrl, USER_AGENT } from '@/lib/utils';

const thumbCache = new TtlCache<Uint8Array>(500, 6 * 60 * 60 * 1000);

export const GET: APIRoute = async ({ url }) => {
  const targetUrl = url.searchParams.get('url') || '';
  const requestedW = Number.parseInt(url.searchParams.get('w') || '480', 10);
  const shouldTrim = url.searchParams.get('trim') !== '0';
  const width = Number.isFinite(requestedW) ? Math.min(720, Math.max(200, requestedW)) : 480;
  const height = Math.round((width * 2) / 3);

  if (!targetUrl || !isAllowedMediaUrl(targetUrl)) {
    return new Response('Invalid or disallowed image URL', { status: 400 });
  }

  const cacheKey = `${width}x${height}:t${shouldTrim ? 1 : 0}:${targetUrl}`;
  const cached = thumbCache.get(cacheKey);
  if (cached) {
    return new Response(new Uint8Array(cached), {
      status: 200,
      headers: {
        'Content-Type': 'image/webp',
        'Cache-Control': 'public, max-age=86400, immutable',
        'X-Thumb-Cache': 'HIT',
      },
    });
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    let upstream: Response;
    try {
      upstream = await fetch(targetUrl, {
        headers: { 'User-Agent': USER_AGENT },
        redirect: 'follow',
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    if (!upstream.ok) {
      return new Response(`Upstream failed (${upstream.status})`, { status: 502 });
    }

    const inputBytes = new Uint8Array(await upstream.arrayBuffer());
    let pipeline = sharp(inputBytes).rotate();

    if (shouldTrim) {
      try {
        const trimmed = await sharp(inputBytes).rotate().trim({ threshold: 18 }).toBuffer();
        const tMeta = await sharp(trimmed).metadata();
        if ((tMeta.width || 0) >= 200 && (tMeta.height || 0) >= 120) {
          pipeline = sharp(trimmed);
        }
      } catch {
        // Keep untrimmed pipeline if image is uniform
      }
    }

    const output = await pipeline
      .resize(width, height, {
        fit: 'cover',
        position: 'attention',
        withoutEnlargement: true,
      })
      .webp({ quality: 78 })
      .toBuffer();

    const webpBytes = new Uint8Array(output.buffer, output.byteOffset, output.byteLength);
    thumbCache.set(cacheKey, webpBytes);

    return new Response(new Uint8Array(webpBytes), {
      status: 200,
      headers: {
        'Content-Type': 'image/webp',
        'Cache-Control': 'public, max-age=86400, immutable',
        'X-Thumb-Cache': 'MISS',
      },
    });
  } catch {
    return new Response('Failed to generate thumbnail', { status: 502 });
  }
};
