import type { ProviderSearchResult, SearchParams, Wallpaper, WallpaperProvider } from '../types';
import { computeRatioLabel, fetchJson, matchesAspectRatio, matchesResolution } from '../utils';

interface SpotlightAd {
  entityId?: string;
  title?: string;
  copyright?: string;
  description?: string;
  landscapeImage?: { asset?: string };
  portraitImage?: { asset?: string };
  ctaUri?: string;
}

interface SpotlightBatchResponse {
  batchrsp?: {
    items?: Array<{ item?: string }>;
  };
}

const REGIONS = [
  { country: 'US', locale: 'en-US' },
  { country: 'GB', locale: 'en-GB' },
  { country: 'DE', locale: 'de-DE' },
  { country: 'JP', locale: 'ja-JP' },
  { country: 'AU', locale: 'en-AU' },
  { country: 'CA', locale: 'en-CA' },
];

const seenSpotlight = new Map<string, Wallpaper>();

function idFromUrl(rawUrl: string): string {
  const file = rawUrl.split('/').pop()?.split('?')[0] || rawUrl;
  const match = /^([a-f0-9-]{8,36})/i.exec(file);
  if (match) return match[1].slice(0, 16);
  let hash = 0;
  for (let i = 0; i < file.length; i++) {
    hash = (hash * 31 + file.charCodeAt(i)) | 0;
  }
  return Math.abs(hash).toString(36);
}

function parseDims(url: string, portrait: boolean): { width: number; height: number } {
  const match = /_(\d{3,4})x(\d{3,4})\./i.exec(url);
  if (match) return { width: Number(match[1]), height: Number(match[2]) };
  return portrait ? { width: 1080, height: 1920 } : { width: 3840, height: 2160 };
}

export const spotlightProvider: WallpaperProvider = {
  id: 'spotlight',
  name: 'Win Spotlight',
  shortName: 'WIN',
  description: 'Official Windows 11 Spotlight 4K UHD (3840×2160) photography (no key needed)',
  defaultEnabled: true,
  accentColor: '#38bdf8',
  group: 'curated',

  async search(params: SearchParams, limit: number): Promise<ProviderSearchResult> {
    const page = Math.max(1, params.page || 1);
    const portraitMode = params.ratio === '9x16';
    const regionSlice = page === 1 ? REGIONS.slice(0, 3) : page === 2 ? REGIONS.slice(3, 6) : [];
    if (regionSlice.length === 0) return { items: [], hasMore: false };

    const batches = await Promise.allSettled(
      regionSlice.map((r) =>
        fetchJson<SpotlightBatchResponse>(
          `https://fd.api.iris.microsoft.com/v4/api/selection?&placement=88000820&bcnt=4&country=${r.country}&locale=${r.locale}&fmt=json`,
        ),
      ),
    );

    const seenUrls = new Set<string>();
    const results: Wallpaper[] = [];

    for (const outcome of batches) {
      if (outcome.status !== 'fulfilled') continue;
      for (const entry of outcome.value.batchrsp?.items || []) {
        if (!entry.item) continue;
        try {
          const parsed = JSON.parse(entry.item) as { ad?: SpotlightAd };
          const ad = parsed.ad;
          if (!ad) continue;
          const imgUrl = portraitMode
            ? ad.portraitImage?.asset || ad.landscapeImage?.asset
            : ad.landscapeImage?.asset || ad.portraitImage?.asset;
          if (!imgUrl || seenUrls.has(imgUrl)) continue;
          seenUrls.add(imgUrl);

          const { width, height } = parseDims(imgUrl, portraitMode);
          const id = idFromUrl(imgUrl);
          const title = ad.title || ad.description || `Windows Spotlight ${id}`;
          const author = (ad.copyright || 'Microsoft Spotlight').replace(/^©\s*/, '');

          const wp: Wallpaper = {
            uid: `spotlight:${id}`,
            id,
            source: 'spotlight',
            title,
            thumbUrl: `/api/thumb?url=${encodeURIComponent(imgUrl)}&w=480`,
            previewUrl: imgUrl,
            fullUrl: imgUrl,
            sourceUrl: 'https://www.microsoft.com/windows',
            width,
            height,
            ratio: height > 0 ? width / height : 16 / 9,
            ratioLabel: computeRatioLabel(width, height),
            fileType: 'JPG',
            colors: [],
            tags: [
              'windows spotlight',
              '4k',
              'uhd',
              ...title
                .toLowerCase()
                .replace(/[^a-z0-9\s]/g, ' ')
                .split(/\s+/)
                .filter((w) => w.length > 3)
                .slice(0, 5),
            ],
            category: 'photography',
            author,
            detailsLoaded: true,
          };

          seenSpotlight.set(id, wp);
          results.push(wp);
        } catch {
          // skip malformed entry
        }
      }
    }

    let filtered = results.filter(
      (wp) =>
        matchesResolution(wp.width, wp.height, params.minRes) &&
        matchesAspectRatio(wp.width, wp.height, params.ratio),
    );

    if (params.q && params.q.trim()) {
      const needle = params.q.trim().toLowerCase();
      filtered = filtered.filter(
        (wp) =>
          wp.title.toLowerCase().includes(needle) ||
          (wp.author || '').toLowerCase().includes(needle) ||
          wp.tags.some((t) => t.toLowerCase().includes(needle)),
      );
    }

    return {
      items: filtered.slice(0, limit),
      hasMore: page === 1,
    };
  },

  async getById(id: string): Promise<Wallpaper | null> {
    return seenSpotlight.get(id) || null;
  },
};
