import { TtlCache } from '../cache';
import type { ProviderSearchResult, SearchParams, Wallpaper, WallpaperProvider } from '../types';
import {
  computeRatioLabel,
  fetchJson,
  getEnv,
  matchesAspectRatio,
  matchesResolution,
} from '../utils';

interface OpenverseImage {
  id: string;
  title?: string;
  creator?: string;
  creator_url?: string;
  source?: string;
  provider?: string;
  category?: string;
  url: string;
  thumbnail?: string;
  filetype?: string;
  width?: number;
  height?: number;
  filesize?: number;
  license?: string;
  foreign_landing_url?: string;
  is_sensitive?: boolean;
  tags?: Array<{ name: string }>;
}

interface OpenverseSearchResponse {
  result_count: number;
  page_count: number;
  page_size: number;
  page: number;
  results: OpenverseImage[];
}

const openverseCache = new TtlCache<OpenverseSearchResponse>(300, 30 * 60 * 1000);
const inflightOpenverse = new Map<string, Promise<OpenverseSearchResponse>>();

interface OpenverseTokenResponse {
  access_token?: string;
  expires_in?: number;
}

let cachedToken: { token: string; expiresAt: number } | null = null;
let inflightToken: Promise<string | null> | null = null;

async function getAccessToken(): Promise<string | null> {
  // Direct static token override if provided
  const staticToken = getEnv('OPENVERSE_ACCESS_TOKEN');
  if (staticToken) return staticToken;

  const clientId = getEnv('OPENVERSE_CLIENT_ID');
  const clientSecret = getEnv('OPENVERSE_CLIENT_SECRET');
  if (!clientId || !clientSecret) return null;

  if (cachedToken && Date.now() < cachedToken.expiresAt - 60_000) {
    return cachedToken.token;
  }

  if (inflightToken) return inflightToken;

  inflightToken = (async () => {
    try {
      const body = new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: clientId,
        client_secret: clientSecret,
      });
      const res = await fetch('https://api.openverse.org/v1/auth_tokens/token/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body: body.toString(),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as OpenverseTokenResponse;
      if (!data?.access_token) return null;
      const ttlMs = (data.expires_in && data.expires_in > 0 ? data.expires_in : 36000) * 1000;
      cachedToken = { token: data.access_token, expiresAt: Date.now() + ttlMs };
      return data.access_token;
    } catch {
      return null;
    } finally {
      inflightToken = null;
    }
  })();

  return inflightToken;
}

function mapAspectRatio(ratio?: SearchParams['ratio']): string | undefined {
  if (ratio === '9x16') return 'tall';
  if (ratio === '1x1') return 'square';
  if (ratio === '16x9' || ratio === '16x10' || ratio === '21x9') return 'wide';
  return undefined;
}

function mapImage(item: OpenverseImage): Wallpaper | null {
  if (!item?.url || item.is_sensitive) return null;
  const width = item.width || 0;
  const height = item.height || 0;
  const tags = (item.tags || []).map((t) => t.name).filter(Boolean);
  const fileType = (item.filetype || item.url.split('.').pop()?.split('?')[0] || 'JPG')
    .toUpperCase()
    .replace('JPEG', 'JPG');

  return {
    uid: `openverse:${item.id}`,
    id: item.id,
    source: 'openverse',
    title: item.title?.trim() || `Openverse #${item.id.slice(0, 8)}`,
    thumbUrl: item.thumbnail || item.url,
    previewUrl: item.url,
    fullUrl: item.url,
    sourceUrl: item.foreign_landing_url || item.url,
    width,
    height,
    ratio: width && height ? width / height : 16 / 9,
    ratioLabel: computeRatioLabel(width, height),
    fileSize: item.filesize,
    fileType: fileType.length <= 4 ? fileType : 'JPG',
    colors: [],
    tags,
    category: item.category || 'photograph',
    author: item.creator || undefined,
    authorUrl: item.creator_url || item.foreign_landing_url || undefined,
    detailsLoaded: true,
  };
}

async function fetchOpenverse<T>(urlStr: string): Promise<T> {
  const token = await getAccessToken();
  const headers: Record<string, string> = {};
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return fetchJson<T>(urlStr, { headers });
}

async function searchCached(urlStr: string): Promise<OpenverseSearchResponse> {
  const cached = openverseCache.get(urlStr);
  if (cached) return cached;

  const existing = inflightOpenverse.get(urlStr);
  if (existing) return existing;

  const req = fetchOpenverse<OpenverseSearchResponse>(urlStr)
    .then((data) => {
      if (data?.results?.length) {
        openverseCache.set(urlStr, data);
      }
      return data;
    })
    .catch((err) => {
      const stale = openverseCache.getStale(urlStr);
      if (stale) return stale;
      throw err;
    })
    .finally(() => {
      inflightOpenverse.delete(urlStr);
    });

  inflightOpenverse.set(urlStr, req);
  return req;
}

export const openverseProvider: WallpaperProvider = {
  id: 'openverse',
  name: 'Openverse',
  shortName: 'OV',
  description: 'High-res public domain & Creative Commons photos via Openverse API',
  defaultEnabled: false,
  accentColor: '#a78bfa',
  group: 'curated',

  async search(params: SearchParams, limit: number): Promise<ProviderSearchResult> {
    const page = Math.max(1, params.page || 1);
    const pageSize = Math.min(20, Math.max(1, limit));
    const author = params.author?.trim().replace(/^@/, '');
    const q = params.q?.trim() || author || 'landscape wallpaper';

    const url = new URL('https://api.openverse.org/v1/images/');
    url.searchParams.set('q', q);
    url.searchParams.set('page', String(page));
    url.searchParams.set('page_size', String(pageSize));
    url.searchParams.set('size', 'large');
    url.searchParams.set('mature', 'false');

    const aspect = mapAspectRatio(params.ratio);
    if (aspect) {
      url.searchParams.set('aspect_ratio', aspect);
    }

    const data = await searchCached(url.toString());
    const authorLower = author?.toLowerCase();

    const items = (data.results || [])
      .filter((img) => !authorLower || img.creator?.toLowerCase() === authorLower)
      .map(mapImage)
      .filter((wp): wp is Wallpaper => Boolean(wp))
      .filter((wp) => matchesResolution(wp.width, wp.height, params.minRes))
      .filter((wp) => matchesAspectRatio(wp.width, wp.height, params.ratio));

    return {
      items,
      hasMore: page < (data.page_count || 1),
      total: data.result_count,
    };
  },

  async getById(id: string): Promise<Wallpaper | null> {
    const cleanId = id.trim();
    if (!/^[a-z0-9-]+$/i.test(cleanId)) return null;

    try {
      const data = await fetchOpenverse<OpenverseImage>(
        `https://api.openverse.org/v1/images/${encodeURIComponent(cleanId)}/`,
      );
      return mapImage(data);
    } catch {
      return null;
    }
  },
};
