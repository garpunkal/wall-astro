import { TtlCache } from '../cache';
import type { ProviderSearchResult, SearchParams, Wallpaper, WallpaperProvider } from '../types';
import {
  computeRatioLabel,
  fetchJson,
  matchesAspectRatio,
  matchesResolution,
  parseResolutionFilter,
} from '../utils';

interface KonachanPost {
  id: number;
  tags: string;
  created_at?: number;
  author?: string;
  score?: number;
  file_size?: number;
  file_url?: string;
  sample_url?: string;
  preview_url?: string;
  jpeg_url?: string;
  width: number;
  height: number;
  rating: string;
}

const konachanCache = new TtlCache<KonachanPost[]>(300, 30 * 60 * 1000);
const inflightKonachan = new Map<string, Promise<KonachanPost[]>>();

function sanitizeTagQuery(raw?: string): string {
  if (!raw) return '';
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function mapPost(post: KonachanPost): Wallpaper | null {
  if (post.rating !== 's') return null;
  const fullUrl = post.file_url || post.jpeg_url;
  const previewUrl = post.jpeg_url || post.sample_url || fullUrl;
  const thumbUrl = post.sample_url || post.preview_url || previewUrl;
  if (!fullUrl || !thumbUrl) return null;

  const width = post.width || 0;
  const height = post.height || 0;
  const tags = (post.tags || '')
    .split(/\s+/)
    .map((t) => t.replace(/_/g, ' ').trim())
    .filter(Boolean);

  const extMatch = /\.([a-z0-9]{3,4})(?:\?|$)/i.exec(fullUrl);
  const fileType = extMatch ? extMatch[1].toUpperCase().replace('JPEG', 'JPG') : 'JPG';
  const title =
    tags.length > 0
      ? tags
          .slice(0, 4)
          .map((t) => t.charAt(0).toUpperCase() + t.slice(1))
          .join(', ')
      : `Konachan #${post.id}`;

  return {
    uid: `konachan:${post.id}`,
    id: String(post.id),
    source: 'konachan',
    title,
    thumbUrl,
    previewUrl: previewUrl || fullUrl,
    fullUrl,
    sourceUrl: `https://konachan.net/post/show/${post.id}`,
    width,
    height,
    ratio: width && height ? width / height : 16 / 9,
    ratioLabel: computeRatioLabel(width, height),
    fileSize: post.file_size,
    fileType,
    colors: [],
    tags,
    category: 'anime',
    author: post.author || undefined,
    authorUrl: post.author ? `https://konachan.net/user/show/${encodeURIComponent(post.author)}` : undefined,
    favorites: post.score,
    createdAt: post.created_at ? new Date(post.created_at * 1000).toISOString() : undefined,
    detailsLoaded: true,
  };
}

async function fetchPostsCached(urlStr: string): Promise<KonachanPost[]> {
  const cached = konachanCache.get(urlStr);
  if (cached) return cached;

  const existing = inflightKonachan.get(urlStr);
  if (existing) return existing;

  const req = fetchJson<KonachanPost[]>(urlStr)
    .then((posts) => {
      if (Array.isArray(posts) && posts.length > 0) {
        konachanCache.set(urlStr, posts);
      }
      return Array.isArray(posts) ? posts : [];
    })
    .catch((err) => {
      const stale = konachanCache.getStale(urlStr);
      if (stale) return stale;
      throw err;
    })
    .finally(() => {
      inflightKonachan.delete(urlStr);
    });

  inflightKonachan.set(urlStr, req);
  return req;
}

export const konachanProvider: WallpaperProvider = {
  id: 'konachan',
  name: 'Konachan',
  shortName: 'KC',
  description: 'High-resolution SFW digital art & desktop wallpapers from konachan.net',
  defaultEnabled: false,
  accentColor: '#f472b6',
  group: 'curated',

  async search(params: SearchParams, limit: number): Promise<ProviderSearchResult> {
    const page = Math.max(1, params.page || 1);
    const perPage = Math.min(40, Math.max(1, limit));

    const tagParts: string[] = ['rating:safe'];

    const author = params.author?.trim().replace(/^@/, '');
    if (author) {
      tagParts.push(`user:${author}`);
    }

    const q = sanitizeTagQuery(params.q);
    if (q) {
      tagParts.push(q);
    }

    const minRes = parseResolutionFilter(params.minRes);
    if (minRes) {
      tagParts.push(`width:>=${minRes.minW}`);
      tagParts.push(`height:>=${minRes.minH}`);
    } else {
      // Favor crisp desktop-resolution wallpapers by default
      tagParts.push('width:>=1920');
    }

    if (params.sort === 'toplist' || params.sort === 'views') {
      tagParts.push('order:score');
    } else if (params.sort === 'random') {
      tagParts.push('order:random');
    }

    const url = new URL('https://konachan.net/post.json');
    url.searchParams.set('tags', tagParts.join(' '));
    url.searchParams.set('limit', String(perPage));
    url.searchParams.set('page', String(page));

    const rawPosts = await fetchPostsCached(url.toString());
    const items = rawPosts
      .map(mapPost)
      .filter((wp): wp is Wallpaper => Boolean(wp))
      .filter((wp) => matchesResolution(wp.width, wp.height, params.minRes))
      .filter((wp) => matchesAspectRatio(wp.width, wp.height, params.ratio));

    return {
      items,
      hasMore: rawPosts.length >= perPage,
    };
  },

  async getById(id: string): Promise<Wallpaper | null> {
    const cleanId = id.trim();
    if (!/^\d+$/.test(cleanId)) return null;

    try {
      const url = `https://konachan.net/post.json?tags=id:${encodeURIComponent(cleanId)}`;
      const posts = await fetchPostsCached(url);
      return posts[0] ? mapPost(posts[0]) : null;
    } catch {
      return null;
    }
  },
};
