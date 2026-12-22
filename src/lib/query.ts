import { isValidSource } from './providers';
import type {
  AspectRatioFilter,
  CategoryFilter,
  MinResolutionFilter,
  PurityLevel,
  SearchParams,
  SortOption,
  SourceId,
  TopRange,
} from './types';
import { normalizeHex } from './utils';

const VALID_SORTS = new Set<SortOption>(['latest', 'toplist', 'random', 'views']);
const VALID_TOP_RANGES = new Set<TopRange>(['1d', '3d', '1w', '1M', '3M', '1y']);
const VALID_RATIOS = new Set<AspectRatioFilter>(['', '16x9', '16x10', '21x9', '9x16', '1x1']);
const VALID_RES = new Set<MinResolutionFilter>([
  '',
  '1920x1080',
  '2560x1440',
  '3840x2160',
  '3440x1440',
]);
const VALID_CATEGORIES = new Set<CategoryFilter>(['all', 'general']);
const VALID_PURITIES = new Set<PurityLevel>([25, 50, 75, 100]);

export function normalizePurity(raw?: string | number | null): PurityLevel {
  const n = typeof raw === 'number' ? raw : Number.parseInt(String(raw ?? ''), 10);
  if (VALID_PURITIES.has(n as PurityLevel)) return n as PurityLevel;
  if (Number.isFinite(n)) {
    if (n >= 90) return 100;
    if (n >= 65) return 75;
    if (n >= 40) return 50;
    return 25;
  }
  return 25;
}

export function parseSearchParams(sp: URLSearchParams): SearchParams {
  const q = sp.get('q')?.trim() || undefined;
  const author = sp.get('author')?.trim().replace(/^@/, '') || undefined;

  const rawSources = sp.get('sources') || sp.get('source') || '';
  const sources: SourceId[] | undefined = rawSources
    ? rawSources
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(isValidSource)
    : undefined;

  const rawSort = (sp.get('sort') || 'latest') as SortOption;
  const sort: SortOption = VALID_SORTS.has(rawSort) ? rawSort : 'latest';

  const rawTopRange = (sp.get('topRange') || '1M') as TopRange;
  const topRange: TopRange = VALID_TOP_RANGES.has(rawTopRange) ? rawTopRange : '1M';

  const rawMinRes = (sp.get('minRes') || '') as MinResolutionFilter;
  const minRes: MinResolutionFilter = VALID_RES.has(rawMinRes) ? rawMinRes : '';

  const rawRatio = (sp.get('ratio') || '') as AspectRatioFilter;
  const ratio: AspectRatioFilter = VALID_RATIOS.has(rawRatio) ? rawRatio : '';

  const rawCat = (sp.get('category') || 'all') as CategoryFilter;
  const category: CategoryFilter = VALID_CATEGORIES.has(rawCat) ? rawCat : 'all';

  const color = normalizeHex(sp.get('color') || undefined) || undefined;
  const purity = normalizePurity(sp.get('purity'));

  const parsedPage = Number.parseInt(sp.get('page') || '1', 10);
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? Math.min(parsedPage, 100) : 1;

  const seed = sp.get('seed')?.trim() || undefined;

  return {
    q,
    author,
    sources: sources && sources.length > 0 ? sources : undefined,
    sort,
    topRange,
    minRes,
    ratio,
    category,
    color,
    purity,
    page,
    seed,
  };
}
