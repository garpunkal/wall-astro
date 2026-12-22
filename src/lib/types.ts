export type SourceId = 'wallhaven' | 'pixabay' | 'konachan' | 'openverse';

export type SourceGroup = 'curated';

export type SortOption = 'latest' | 'toplist' | 'random' | 'views';

export type TopRange = '1d' | '3d' | '1w' | '1M' | '3M' | '1y';

export type AspectRatioFilter = '' | '16x9' | '16x10' | '21x9' | '9x16' | '1x1';

export type MinResolutionFilter = '' | '1920x1080' | '2560x1440' | '3840x2160' | '3440x1440';

export type CategoryFilter = 'all' | 'general';

export type PurityLevel = 25 | 50 | 75 | 100;

export interface Wallpaper {
  uid: string;
  id: string;
  source: SourceId;
  title: string;
  thumbUrl: string;
  previewUrl: string;
  fullUrl: string;
  sourceUrl: string;
  width: number;
  height: number;
  ratio: number;
  ratioLabel: string;
  fileSize?: number;
  fileType?: string;
  colors: string[];
  tags: string[];
  category?: string;
  author?: string;
  authorUrl?: string;
  views?: number;
  favorites?: number;
  createdAt?: string;
  detailsLoaded?: boolean;
}

export interface SearchParams {
  q?: string;
  author?: string;
  sources?: SourceId[];
  sort?: SortOption;
  topRange?: TopRange;
  minRes?: MinResolutionFilter;
  ratio?: AspectRatioFilter;
  category?: CategoryFilter;
  color?: string;
  purity?: PurityLevel;
  page?: number;
  seed?: string;
}

export interface SourceStatus {
  id: SourceId;
  name: string;
  shortName: string;
  description: string;
  defaultEnabled: boolean;
  accentColor: string;
  group: SourceGroup;
}

export interface ProviderSearchResult {
  items: Wallpaper[];
  hasMore: boolean;
  total?: number;
  seed?: string;
}

export interface AggregatedSearchResult {
  items: Wallpaper[];
  page: number;
  hasMore: boolean;
  seed?: string;
  sources: SourceStatus[];
  activeSources: SourceId[];
  warnings: Array<{ source: SourceId; message: string }>;
}

export interface WallpaperProvider {
  id: SourceId;
  name: string;
  shortName: string;
  description: string;
  defaultEnabled: boolean;
  accentColor: string;
  group: SourceGroup;
  search(params: SearchParams, limit: number): Promise<ProviderSearchResult>;
  getById(id: string): Promise<Wallpaper | null>;
}
