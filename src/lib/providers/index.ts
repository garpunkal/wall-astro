import { detailCache, searchCache } from '../cache';
import { isSafeSearchQuery, isStrictlySafeWallpaper } from '../safety';
import type {
  AggregatedSearchResult,
  SearchParams,
  SourceId,
  SourceStatus,
  Wallpaper,
  WallpaperProvider,
} from '../types';
import { konachanProvider } from './konachan';
import { openverseProvider } from './openverse';
import { pixabayProvider } from './pixabay';
import { wallhavenProvider } from './wallhaven';

export const PROVIDERS: Record<SourceId, WallpaperProvider> = {
  wallhaven: wallhavenProvider,
  pixabay: pixabayProvider,
  konachan: konachanProvider,
  openverse: openverseProvider,
};

export const PROVIDER_ORDER: SourceId[] = [
  'wallhaven',
  'pixabay',
  'konachan',
  'openverse',
];

export function isValidSource(source: string): source is SourceId {
  return source in PROVIDERS;
}

export function getSourceStatuses(): SourceStatus[] {
  return PROVIDER_ORDER.map((id) => {
    const p = PROVIDERS[id];
    return {
      id: p.id,
      name: p.name,
      shortName: p.shortName,
      description: p.description,
      defaultEnabled: p.defaultEnabled,
      accentColor: p.accentColor,
      group: p.group,
    };
  });
}

export function getDefaultSources(): SourceId[] {
  return PROVIDER_ORDER.filter((id) => PROVIDERS[id].defaultEnabled);
}

function interleaveResults(buckets: Wallpaper[][]): Wallpaper[] {
  const result: Wallpaper[] = [];
  const seen = new Set<string>();
  const maxLen = Math.max(0, ...buckets.map((b) => b.length));

  for (let i = 0; i < maxLen; i++) {
    for (const bucket of buckets) {
      const item = bucket[i];
      if (item && !seen.has(item.uid)) {
        seen.add(item.uid);
        result.push(item);
      }
    }
  }
  return result;
}

const inflightSearches = new Map<string, Promise<AggregatedSearchResult>>();
const inflightDetails = new Map<string, Promise<Wallpaper | null>>();

function getSearchCacheTtlMs(params: SearchParams): number {
  // Stable queries (author pages, toplist, most viewed) change slowly
  if (params.author || params.sort === 'toplist' || params.sort === 'views') {
    return 60 * 60 * 1000;
  }
  return 15 * 60 * 1000;
}

export async function searchWallpapers(params: SearchParams): Promise<AggregatedSearchResult> {
  const statuses = getSourceStatuses();
  const page = Math.max(1, params.page || 1);

  const requested =
    params.sources && params.sources.length > 0 ? params.sources : getDefaultSources();

  const activeSources = requested.filter(isValidSource);
  const effectiveSources: SourceId[] =
    activeSources.length > 0 ? activeSources : ['wallhaven'];

  const purity = params.purity ?? 25;

  if (!isSafeSearchQuery(params.q, purity)) {
    return {
      items: [],
      page,
      hasMore: false,
      sources: statuses,
      activeSources: effectiveSources,
      warnings: [],
    };
  }

  const cacheable = !(params.sort === 'random' && !params.seed);
  const cacheKey = JSON.stringify({ v: 2, ...params, purity, sources: effectiveSources, page });

  if (cacheable) {
    const cached = searchCache.get(cacheKey) as AggregatedSearchResult | undefined;
    if (cached) {
      return { ...cached, sources: statuses };
    }
    const existing = inflightSearches.get(cacheKey);
    if (existing) {
      const shared = await existing;
      return { ...shared, sources: statuses };
    }
  }

  const runSearch = async (): Promise<AggregatedSearchResult> => {
    const perSourceLimit =
      effectiveSources.length === 1
        ? 24
        : effectiveSources.length === 2
          ? 14
          : effectiveSources.length <= 4
            ? 8
            : 6;
    const warnings: Array<{ source: SourceId; message: string }> = [];

    const settled = await Promise.allSettled(
      effectiveSources.map(async (sourceId) => {
        const provider = PROVIDERS[sourceId];
        const result = await provider.search({ ...params, purity, page }, perSourceLimit);
        return { sourceId, result };
      }),
    );

    const buckets: Wallpaper[][] = [];
    let hasMore = false;
    let nextSeed = params.seed;

    for (let idx = 0; idx < settled.length; idx++) {
      const outcome = settled[idx];
      const sourceId = effectiveSources[idx];
      if (outcome.status === 'fulfilled') {
        const safeItems = outcome.value.result.items.filter((item) =>
          isStrictlySafeWallpaper(item, purity),
        );
        buckets.push(safeItems);
        if (outcome.value.result.hasMore) hasMore = true;
        if (outcome.value.result.seed) nextSeed = outcome.value.result.seed;
      } else {
        const msg =
          outcome.reason instanceof Error ? outcome.reason.message : 'Source request failed';
        warnings.push({
          source: sourceId,
          message: msg,
        });
      }
    }

    const items = interleaveResults(buckets);

    const response: AggregatedSearchResult = {
      items,
      page,
      hasMore,
      seed: nextSeed,
      sources: statuses,
      activeSources: effectiveSources,
      warnings,
    };

    if (cacheable && items.length > 0) {
      searchCache.set(cacheKey, response, getSearchCacheTtlMs(params));
    }

    return response;
  };

  if (!cacheable) {
    return runSearch();
  }

  const promise = runSearch().finally(() => {
    inflightSearches.delete(cacheKey);
  });
  inflightSearches.set(cacheKey, promise);
  return promise;
}

export async function getWallpaperDetail(source: SourceId, id: string): Promise<Wallpaper | null> {
  const key = `${source}:${id}`;
  const cached = detailCache.get(key) as Wallpaper | undefined;
  if (cached) return cached;

  const existing = inflightDetails.get(key);
  if (existing) return existing;

  const provider = PROVIDERS[source];
  if (!provider) return null;

  const promise = provider
    .getById(id)
    .then((detail) => {
      if (detail) {
        detailCache.set(key, detail);
      }
      return detail;
    })
    .finally(() => {
      inflightDetails.delete(key);
    });
  inflightDetails.set(key, promise);
  return promise;
}
