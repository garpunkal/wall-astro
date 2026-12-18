import type { ProviderSearchResult, SearchParams, Wallpaper, WallpaperProvider } from '../types';
import { computeRatioLabel, fetchJson, matchesAspectRatio, matchesResolution } from '../utils';

interface WallpaperHubResolution {
  width: number;
  height: number;
  resolutionLabel?: string;
  url: string;
  download?: string;
}

interface WallpaperHubVariation {
  title?: string;
  thumbnail?: string;
  resolutions?: WallpaperHubResolution[];
}

interface WallpaperHubEntity {
  id: string;
  title?: string;
  description?: string;
  thumbnail?: string;
  tags?: string[];
  colors?: string[];
  creators?: Array<{ name?: string; url?: string }>;
  variations?: WallpaperHubVariation[];
  created?: string;
}

interface WallpaperHubListResponse {
  entities?: Array<{ entity: WallpaperHubEntity }>;
  total?: number;
}

interface WallpaperHubDetailResponse {
  entity?: WallpaperHubEntity;
}

function pickBestResolution(
  resolutions: WallpaperHubResolution[],
  ratioFilter?: SearchParams['ratio'],
): WallpaperHubResolution | undefined {
  if (!resolutions || resolutions.length === 0) return undefined;

  if (ratioFilter === '21x9') {
    const ultra = resolutions.find(
      (r) => r.resolutionLabel?.toLowerCase().includes('ultrawide') || r.width / r.height >= 2.1,
    );
    if (ultra) return ultra;
  }
  if (ratioFilter === '9x16') {
    const mobile = resolutions.find(
      (r) => r.height > r.width || r.resolutionLabel?.toLowerCase().includes('mobile'),
    );
    if (mobile) return mobile;
  }

  return [...resolutions].sort((a, b) => b.width * b.height - a.width * a.height)[0];
}

function mapEntity(entity: WallpaperHubEntity, ratioFilter?: SearchParams['ratio']): Wallpaper | null {
  const variation = entity.variations?.[0];
  const resolutions = variation?.resolutions || [];
  const best = pickBestResolution(resolutions, ratioFilter);

  const fullUrl = best?.url || entity.thumbnail;
  const thumbUrl = entity.thumbnail || variation?.thumbnail || fullUrl;
  if (!thumbUrl || !fullUrl) return null;

  const width = best?.width || 3840;
  const height = best?.height || 2160;
  const creator = entity.creators?.[0];

  const colors = (entity.colors || [])
    .map((c) => (c.startsWith('#') ? c : `#${c}`))
    .filter((c) => /^#[0-9a-fA-F]{6}$/.test(c))
    .slice(0, 5);

  return {
    uid: `wallpaperhub:${entity.id}`,
    id: String(entity.id),
    source: 'wallpaperhub',
    title: entity.title || `WallpaperHub #${entity.id}`,
    thumbUrl,
    previewUrl: fullUrl,
    fullUrl,
    sourceUrl: `https://wallpaperhub.app/wallpapers/${encodeURIComponent(entity.id)}`,
    width,
    height,
    ratio: height > 0 ? width / height : 16 / 9,
    ratioLabel: computeRatioLabel(width, height),
    fileType: fullUrl.split('?')[0]?.split('.').pop()?.toUpperCase() || 'JPG',
    colors,
    tags: (entity.tags || []).filter(Boolean).slice(0, 14),
    category: 'general',
    author: creator?.name || 'WallpaperHub',
    authorUrl: creator?.url || 'https://wallpaperhub.app/',
    createdAt: entity.created,
    detailsLoaded: true,
  };
}

export const wallpaperHubProvider: WallpaperProvider = {
  id: 'wallpaperhub',
  name: 'WallpaperHub',
  shortName: 'HUB',
  description: 'Curated 4K, 5K & ultrawide minimal, Fluent & landscape wallpapers',
  defaultEnabled: true,
  accentColor: '#3b82f6',
  group: 'curated',

  async search(params: SearchParams, limit: number): Promise<ProviderSearchResult> {
    const page = Math.max(1, params.page || 1);
    const url = new URL('https://wallpaperhub.app/api/v1/wallpapers');
    url.searchParams.set('limit', String(Math.min(24, Math.max(12, limit * 2))));
    url.searchParams.set('page', String(page));
    if (params.q && params.q.trim()) {
      url.searchParams.set('q', params.q.trim());
    }

    const res = await fetchJson<WallpaperHubListResponse>(url.toString());
    const entities = (res.entities || []).map((e) => e.entity).filter(Boolean);

    let items = entities
      .map((e) => mapEntity(e, params.ratio))
      .filter((wp): wp is Wallpaper => wp !== null)
      .filter(
        (wp) =>
          matchesResolution(wp.width, wp.height, params.minRes) &&
          matchesAspectRatio(wp.width, wp.height, params.ratio),
      );

    if (params.q && params.q.trim()) {
      const needle = params.q.trim().toLowerCase();
      const matched = items.filter(
        (wp) =>
          wp.title.toLowerCase().includes(needle) ||
          wp.tags.some((t) => t.toLowerCase().includes(needle)),
      );
      if (matched.length > 0) items = matched;
    }

    if (params.sort === 'random') {
      items = items.sort(() => Math.random() - 0.5);
    }

    return {
      items: items.slice(0, limit),
      hasMore: entities.length >= 10,
      total: res.total,
    };
  },

  async getById(id: string): Promise<Wallpaper | null> {
    try {
      const res = await fetchJson<WallpaperHubDetailResponse>(
        `https://wallpaperhub.app/api/v1/wallpapers/${encodeURIComponent(id)}`,
      );
      return res.entity ? mapEntity(res.entity) : null;
    } catch {
      return null;
    }
  },
};
