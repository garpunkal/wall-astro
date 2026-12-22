import { TtlCache } from '../cache';
import type { ProviderSearchResult, SearchParams, Wallpaper, WallpaperProvider } from '../types';
import {
  computeRatioLabel,
  fetchJson,
  getEnv,
  matchesAspectRatio,
  matchesResolution,
} from '../utils';

interface PixabayHit {
  id: number;
  pageURL: string;
  type?: string;
  tags?: string;
  previewURL?: string;
  webformatURL?: string;
  largeImageURL?: string;
  imageWidth: number;
  imageHeight: number;
  imageSize?: number;
  views?: number;
  downloads?: number;
  likes?: number;
  user_id?: number;
  user?: string;
}

interface PixabaySearchResponse {
  total: number;
  totalHits: number;
  hits: PixabayHit[];
}

// Pixabay recommends caching search results for 24h
const pixabayCache = new TtlCache<PixabaySearchResponse>(400, 24 * 60 * 60 * 1000);
const inflightPixabay = new Map<string, Promise<PixabaySearchResponse>>();

function mapOrientation(ratio?: SearchParams['ratio']): string {
  if (ratio === '9x16') return 'vertical';
  if (ratio === '16x9' || ratio === '16x10' || ratio === '21x9') return 'horizontal';
  return 'all';
}

function mapHit(hit: PixabayHit): Wallpaper | null {
  const thumbUrl = hit.webformatURL || hit.previewURL;
  const fullUrl = hit.largeImageURL || hit.webformatURL;
  if (!thumbUrl || !fullUrl) return null;

  const width = hit.imageWidth || 1920;
  const height = hit.imageHeight || 1080;
  const tags = (hit.tags || '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
  const title =
    tags.length > 0
      ? tags
          .slice(0, 4)
          .map((t) => t.charAt(0).toUpperCase() + t.slice(1))
          .join(' ')
      : `Pixabay #${hit.id}`;

  const extMatch = /\.([a-z0-9]{3,4})(?:\?|$)/i.exec(fullUrl);
  const fileType = extMatch ? extMatch[1].toUpperCase() : 'JPG';

  return {
    uid: `pixabay:${hit.id}`,
    id: String(hit.id),
    source: 'pixabay',
    title,
    thumbUrl,
    previewUrl: fullUrl,
    fullUrl,
    sourceUrl: hit.pageURL || `https://pixabay.com/photos/${hit.id}/`,
    width,
    height,
    ratio: height > 0 ? width / height : 16 / 9,
    ratioLabel: computeRatioLabel(width, height),
    fileSize: hit.imageSize,
    fileType,
    colors: [],
    tags,
    category: hit.type || 'photo',
    author: hit.user || 'Pixabay',
    authorUrl:
      hit.user && hit.user_id
        ? `https://pixabay.com/users/${encodeURIComponent(hit.user)}-${hit.user_id}/`
        : hit.pageURL || 'https://pixabay.com/',
    views: hit.views,
    favorites: hit.likes,
    detailsLoaded: true,
  };
}

export const pixabayProvider: WallpaperProvider = {
  id: 'pixabay',
  name: 'Pixabay',
  shortName: 'PX',
  description: 'Free high-res photos, digital art & illustrations via Pixabay API',
  defaultEnabled: false,
  accentColor: '#34d399',
  group: 'curated',

  async search(params: SearchParams, limit: number): Promise<ProviderSearchResult> {
    const apiKey = getEnv('PIXABAY_API_KEY');
    if (!apiKey) {
      return { items: [], hasMore: false };
    }

    const page = Math.max(1, params.page || 1);
    const perPage = Math.min(40, Math.max(3, limit));
    const author = params.author?.trim();
    const q = params.q?.trim() || author || 'wallpaper landscape 4k';
    const order = params.sort === 'latest' ? 'latest' : 'popular';
    const orientation = mapOrientation(params.ratio);

    const cacheKey = `${q}|${author || ''}|${page}|${perPage}|${order}|${orientation}`;
    let data = pixabayCache.get(cacheKey);

    if (!data) {
      const existing = inflightPixabay.get(cacheKey);
      if (existing) {
        data = await existing;
      } else {
        const url = new URL('https://pixabay.com/api/');
        url.searchParams.set('key', apiKey);
        url.searchParams.set('q', q);
        url.searchParams.set('image_type', 'all');
        url.searchParams.set('orientation', orientation);
        url.searchParams.set('order', order);
        url.searchParams.set('safesearch', 'true');
        url.searchParams.set('per_page', String(perPage));
        url.searchParams.set('page', String(page));
        if (params.minRes === '3840x2160') {
          url.searchParams.set('min_width', '2560');
        } else if (params.minRes === '2560x1440' || params.minRes === '3440x1440') {
          url.searchParams.set('min_width', '1920');
        } else {
          url.searchParams.set('min_width', '1280');
        }

        const req = fetchJson<PixabaySearchResponse>(url.toString())
          .then((res) => {
            pixabayCache.set(cacheKey, res);
            return res;
          })
          .catch((err) => {
            const stale = pixabayCache.getStale(cacheKey);
            if (stale) return stale;
            throw err;
          })
          .finally(() => {
            inflightPixabay.delete(cacheKey);
          });
        inflightPixabay.set(cacheKey, req);
        data = await req;
      }
    }

    const authorLower = author?.toLowerCase();
    const items = (data.hits || [])
      .filter((hit) => !authorLower || hit.user?.toLowerCase() === authorLower)
      .map(mapHit)
      .filter((wp): wp is Wallpaper => Boolean(wp))
      .filter((wp) => matchesResolution(wp.width, wp.height, params.minRes))
      .filter((wp) => matchesAspectRatio(wp.width, wp.height, params.ratio));

    const totalHits = data.totalHits || 0;
    const hasMore = page * perPage < totalHits && (data.hits?.length || 0) >= perPage;

    return {
      items,
      hasMore,
      total: totalHits,
    };
  },

  async getById(id: string): Promise<Wallpaper | null> {
    const apiKey = getEnv('PIXABAY_API_KEY');
    if (!apiKey) return null;

    const cleanId = id.trim();
    if (!/^\d+$/.test(cleanId)) return null;

    try {
      const url = new URL('https://pixabay.com/api/');
      url.searchParams.set('key', apiKey);
      url.searchParams.set('id', cleanId);
      const data = await fetchJson<PixabaySearchResponse>(url.toString());
      const hit = data.hits?.[0];
      return hit ? mapHit(hit) : null;
    } catch {
      return null;
    }
  },
};
