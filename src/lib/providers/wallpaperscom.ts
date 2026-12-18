import type { ProviderSearchResult, SearchParams, Wallpaper, WallpaperProvider } from '../types';
import { fetchJson } from '../utils';

interface WallpapersComItem {
  id: number;
  title?: string;
  alt?: string;
  high: string;
  thumb: string;
  webp?: string;
  url?: string;
  credit?: string;
  credit_url?: string;
}

interface WallpapersComResponse {
  items?: WallpapersComItem[];
}

const CURATED_4K_SLUGS = [
  '4k',
  '4k-nature',
  '4k-landscape',
  '4k-space',
  '4k-dark',
  '4k-minimalist',
  '4k-mountain',
  '4k-cyberpunk',
  '4k-abstract',
  '4k-ocean',
  '4k-forest',
  '4k-city',
];

const seenItems = new Map<string, Wallpaper>();

function toSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function mapItem(item: WallpapersComItem, keyword: string): Wallpaper {
  const cleanTitle = (item.title || item.alt || `4K Wallpaper #${item.id}`)
    .replace(/^"+|"+$/g, '')
    .trim();
  const fullUrl = item.high || item.webp || item.thumb;
  const thumbUrl = item.thumb || fullUrl;

  const wp: Wallpaper = {
    uid: `wallpaperscom:${item.id}`,
    id: String(item.id),
    source: 'wallpaperscom',
    title: cleanTitle,
    thumbUrl,
    previewUrl: fullUrl,
    fullUrl,
    sourceUrl: item.url || 'https://wallpapers.com/4k',
    width: 3840,
    height: 2160,
    ratio: 16 / 9,
    ratioLabel: '16:9',
    fileType: 'JPG',
    colors: [],
    tags: [
      '4k',
      ...keyword.split('-').filter((w) => w && w !== '4k'),
      ...cleanTitle
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length > 3)
        .slice(0, 5),
    ],
    category: '4k',
    author: item.credit || 'Wallpapers.com',
    authorUrl: item.credit_url || 'https://wallpapers.com/',
    detailsLoaded: true,
  };

  seenItems.set(wp.id, wp);
  return wp;
}

export const wallpapersComProvider: WallpaperProvider = {
  id: 'wallpaperscom',
  name: 'Wallpapers.com',
  shortName: 'WCOM',
  description: '4K desktop wallpapers by theme & keyword (no API key needed)',
  defaultEnabled: true,
  accentColor: '#f59e0b',
  group: 'curated',

  async search(params: SearchParams, limit: number): Promise<ProviderSearchResult> {
    const page = Math.max(1, params.page || 1);
    let slug: string;

    if (params.q && params.q.trim()) {
      if (page > 1) return { items: [], hasMore: false };
      slug = toSlug(params.q) || '4k';
    } else if (params.sort === 'random') {
      slug = CURATED_4K_SLUGS[Math.floor(Math.random() * CURATED_4K_SLUGS.length)];
    } else {
      if (page > CURATED_4K_SLUGS.length) return { items: [], hasMore: false };
      slug = CURATED_4K_SLUGS[page - 1];
    }

    const res = await fetchJson<WallpapersComResponse>(
      `https://wallpapers.com/api/v1/keyword/${encodeURIComponent(slug)}`,
    );
    let items = (res.items || [])
      .filter((i) => Boolean(i.high || i.thumb))
      .map((i) => mapItem(i, slug));

    if (params.sort === 'random') {
      items = items.sort(() => Math.random() - 0.5);
    }

    return {
      items: items.slice(0, limit),
      hasMore: params.q ? false : page < CURATED_4K_SLUGS.length,
    };
  },

  async getById(id: string): Promise<Wallpaper | null> {
    return seenItems.get(id) || null;
  },
};
