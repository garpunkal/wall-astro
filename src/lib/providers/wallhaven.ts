import { TtlCache } from '../cache';
import type { ProviderSearchResult, SearchParams, Wallpaper, WallpaperProvider } from '../types';
import { computeRatioLabel, getEnv, normalizeHex, USER_AGENT } from '../utils';

interface WallhavenTag {
  id: number;
  name: string;
  category: string;
}

interface WallhavenItem {
  id: string;
  url: string;
  short_url: string;
  views: number;
  favorites: number;
  category: string;
  purity: string;
  dimension_x: number;
  dimension_y: number;
  resolution: string;
  ratio: string;
  file_size: number;
  file_type: string;
  created_at: string;
  colors: string[];
  path: string;
  thumbs: {
    large: string;
    original: string;
    small: string;
  };
  uploader?: {
    username: string;
  };
  tags?: WallhavenTag[];
}

interface WallhavenSearchResponse {
  data: WallhavenItem[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    seed: string | null;
  };
}

interface WallhavenDetailResponse {
  data: WallhavenItem;
}

const upstreamPageCache = new TtlCache<WallhavenSearchResponse>(400, 30 * 60 * 1000);
const inflightUpstream = new Map<string, Promise<WallhavenSearchResponse>>();
let lastRequestAt = 0;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function wallhavenFetchJson<T>(url: string, attempt = 0): Promise<T> {
  // Keep at least 350ms spacing between Wallhaven calls to respect their 45 req/min limit
  const now = Date.now();
  const waitMs = Math.max(0, 350 - (now - lastRequestAt));
  if (waitMs > 0) await sleep(waitMs);
  lastRequestAt = Date.now();

  const headers: Record<string, string> = {
    'User-Agent': USER_AGENT,
    Accept: 'application/json',
  };
  const apiKey = getEnv('WALLHAVEN_API_KEY');
  if (apiKey) {
    headers['X-API-Key'] = apiKey;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9500);
  let res: Response;
  try {
    res = await fetch(url, { headers, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 429) {
    if (attempt < 1) {
      const retryAfter = Number.parseInt(res.headers.get('retry-after') || '', 10);
      const backoffMs = Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter * 1000, 3000) : 1500;
      await sleep(backoffMs);
      return wallhavenFetchJson<T>(url, attempt + 1);
    }
    throw new Error('Rate-limited (45 req/min) — pause a few seconds and scroll again');
  }

  if (!res.ok) {
    throw new Error(`HTTP ${res.status} ${res.statusText}`);
  }

  return (await res.json()) as T;
}

const BASE_SAFE_EXCLUSIONS =
  '-bikini -lingerie -swimsuit -nude -sexy -cleavage -ecchi -hentai -underwear -nsfw';

const STRICT_EXCLUSIONS = `${BASE_SAFE_EXCLUSIONS} -waifu -anime -cosplay -glamour -thighs`;

const ULTRA_EXCLUSIONS = `${STRICT_EXCLUSIONS} -woman -women -girl -girls -portrait -model -person -people`;

function getWallhavenPurityConfig(purity: SearchParams['purity'] = 25): {
  purityParam: string;
  categories: string;
  exclusions: string;
  allowCategories: Set<string>;
  allowPurities: Set<string>;
} {
  if (purity >= 100) {
    return {
      purityParam: '100',
      categories: '100',
      exclusions: ULTRA_EXCLUSIONS,
      allowCategories: new Set(['general']),
      allowPurities: new Set(['sfw']),
    };
  }
  if (purity >= 75) {
    return {
      purityParam: '100',
      categories: '100',
      exclusions: STRICT_EXCLUSIONS,
      allowCategories: new Set(['general']),
      allowPurities: new Set(['sfw']),
    };
  }
  if (purity >= 50) {
    return {
      purityParam: '100',
      categories: '110',
      exclusions: BASE_SAFE_EXCLUSIONS,
      allowCategories: new Set(['general', 'anime']),
      allowPurities: new Set(['sfw']),
    };
  }
  return {
    purityParam: '100',
    categories: '111',
    exclusions: BASE_SAFE_EXCLUSIONS,
    allowCategories: new Set(['general', 'anime', 'people']),
    allowPurities: new Set(['sfw']),
  };
}

function mapSort(sort?: SearchParams['sort']): string {
  switch (sort) {
    case 'toplist':
      return 'toplist';
    case 'random':
      return 'random';
    case 'views':
      return 'views';
    default:
      return 'date_added';
  }
}

function mapItem(item: WallhavenItem, detailsLoaded = false): Wallpaper {
  const width = item.dimension_x || 0;
  const height = item.dimension_y || 0;
  const ext = item.file_type?.split('/')[1]?.toUpperCase() || item.path.split('.').pop()?.toUpperCase();
  const tags = item.tags ? item.tags.map((t) => t.name) : [];

  return {
    uid: `wallhaven:${item.id}`,
    id: item.id,
    source: 'wallhaven',
    title: tags.length > 0 ? tags.slice(0, 3).join(', ') : `Wallhaven #${item.id}`,
    thumbUrl: item.thumbs?.large || item.thumbs?.original || item.path,
    previewUrl: item.path,
    fullUrl: item.path,
    sourceUrl: item.url || `https://wallhaven.cc/w/${item.id}`,
    width,
    height,
    ratio: height > 0 ? width / height : 1.77,
    ratioLabel: computeRatioLabel(width, height),
    fileSize: item.file_size,
    fileType: ext,
    colors: (item.colors || []).map((c) => (c.startsWith('#') ? c : `#${c}`)),
    tags,
    category: item.category,
    author: item.uploader?.username,
    authorUrl: item.uploader?.username ? `https://wallhaven.cc/user/${item.uploader.username}` : undefined,
    views: item.views,
    favorites: item.favorites,
    createdAt: item.created_at,
    detailsLoaded,
  };
}

export const wallhavenProvider: WallpaperProvider = {
  id: 'wallhaven',
  name: 'Wallhaven',
  shortName: 'WH',
  description: 'Curated HD, 4K & ultrawide wallpapers',
  defaultEnabled: true,
  accentColor: '#22d3ee',
  group: 'curated',

  async search(params: SearchParams, limit: number): Promise<ProviderSearchResult> {
    const cfg = getWallhavenPurityConfig(params.purity ?? 25);
    const appPage = Math.max(1, params.page || 1);

    // Wallhaven always returns 24 items per API page. Buffer and slice across virtual pages
    // so 1 Wallhaven request serves up to 3 app pages (reducing API calls by 3x).
    const safeLimit = Math.min(24, Math.max(1, limit));
    const globalStart = (appPage - 1) * safeLimit;
    const whPage = Math.floor(globalStart / 24) + 1;
    const sliceOffset = globalStart % 24;

    const url = new URL('https://wallhaven.cc/api/v1/search');
    url.searchParams.set('purity', cfg.purityParam);
    url.searchParams.set('categories', cfg.categories);
    url.searchParams.set('sorting', mapSort(params.sort));
    url.searchParams.set('order', 'desc');
    url.searchParams.set('page', String(whPage));

    const userQuery = params.q?.trim();
    const authorQuery = params.author?.trim() ? `@${params.author.trim().replace(/^@/, '')}` : '';
    const combinedQuery = [authorQuery, userQuery, cfg.exclusions].filter(Boolean).join(' ');
    if (combinedQuery) {
      url.searchParams.set('q', combinedQuery);
    }
    if (params.sort === 'toplist' && params.topRange) {
      url.searchParams.set('topRange', params.topRange);
    }
    if (params.sort === 'random' && params.seed) {
      url.searchParams.set('seed', params.seed);
    }
    if (params.minRes) {
      url.searchParams.set('atleast', params.minRes);
    }
    if (params.ratio) {
      url.searchParams.set('ratios', params.ratio);
    }
    const cleanHex = normalizeHex(params.color);
    if (cleanHex) {
      url.searchParams.set('colors', cleanHex.slice(1));
    }

    const urlStr = url.toString();
    const cacheable = !(params.sort === 'random' && !params.seed);
    let res = cacheable ? upstreamPageCache.get(urlStr) : undefined;
    if (!res) {
      const existing = cacheable ? inflightUpstream.get(urlStr) : undefined;
      if (existing) {
        res = await existing;
      } else {
        const req = wallhavenFetchJson<WallhavenSearchResponse>(urlStr)
          .then((data) => {
            if (cacheable && data?.data?.length) {
              upstreamPageCache.set(urlStr, data);
            }
            return data;
          })
          .catch((err) => {
            // Serve stale cached page instead of failing during rate limits or transient outages
            const stale = cacheable ? upstreamPageCache.getStale(urlStr) : undefined;
            if (stale) return stale;
            throw err;
          })
          .finally(() => {
            inflightUpstream.delete(urlStr);
          });
        if (cacheable) inflightUpstream.set(urlStr, req);
        res = await req;
      }
    }

    const validItems = (res.data || []).filter(
      (item) => cfg.allowPurities.has(item.purity) && cfg.allowCategories.has(item.category),
    );
    const sliced = validItems.slice(sliceOffset, sliceOffset + safeLimit).map((item) => mapItem(item, false));

    const hasMoreInCurrentBuffer = sliceOffset + safeLimit < validItems.length;
    const hasMoreUpstreamPages = (res.meta?.current_page || whPage) < (res.meta?.last_page || 1);

    return {
      items: sliced,
      hasMore: hasMoreInCurrentBuffer || hasMoreUpstreamPages,
      total: res.meta?.total,
      seed: res.meta?.seed || params.seed,
    };
  },

  async getById(id: string): Promise<Wallpaper | null> {
    const url = `https://wallhaven.cc/api/v1/w/${encodeURIComponent(id)}`;
    try {
      const res = await wallhavenFetchJson<WallhavenDetailResponse>(url);
      if (!res?.data) return null;
      return mapItem(res.data, true);
    } catch {
      return null;
    }
  },
};
