import type {
  AggregatedSearchResult,
  AspectRatioFilter,
  CategoryFilter,
  MinResolutionFilter,
  PurityLevel,
  SearchParams,
  SortOption,
  SourceId,
  SourceStatus,
  TopRange,
  Wallpaper,
} from '../types';
import { COLLECTIONS_EVENT, toggleFavorite } from './collections';
import { SELECT_AUTHOR_EVENT, type SelectAuthorDetail, wallpaperModal } from './modal';
import {
  attachCardContextMenu,
  createWallpaperCardElement,
  escapeHtml,
  showToast,
  syncCardFavoriteState,
} from './ui-helpers';

interface GalleryBootstrap {
  params: SearchParams;
  result: AggregatedSearchResult;
}

const CARD_MIN_KEY = 'wallastro.cardMin';
const WIDTH_MODE_KEY = 'wallastro.widthMode';
const GAP_MODE_KEY = 'wallastro.gapMode';
const PURITY_KEY = 'wallastro.purity';
type WidthMode = 'full' | 'wide' | 'centered';
type GapMode = 'tight' | 'none' | 'normal';

const PURITY_META: Record<PurityLevel, { label: string; colorClass: string }> = {
  100: { label: '100% Max', colorClass: 'text-emerald-300' },
  75: { label: '75% High', colorClass: 'text-teal-300' },
  50: { label: '50% Std', colorClass: 'text-cyan-300' },
  25: { label: '25% Flex', colorClass: 'text-amber-300' },
};

const WIDTH_MODE_MAP: Record<WidthMode, { maxW: string; label: string }> = {
  full: { maxW: '100%', label: 'Width: Full' },
  wide: { maxW: '2200px', label: 'Width: Wide' },
  centered: { maxW: '1440px', label: 'Width: Boxed' },
};

const GAP_MODE_MAP: Record<GapMode, { gap: string; label: string }> = {
  tight: { gap: '0.375rem', label: 'Gap: Tight' },
  none: { gap: '0px', label: 'Gap: None' },
  normal: { gap: '0.75rem', label: 'Gap: Normal' },
};

export function initGallery(): void {
  const bootstrapEl = document.getElementById('gallery-bootstrap');
  const grid = document.getElementById('wallpaper-grid');
  if (!bootstrapEl || !grid) return;

  let bootstrap: GalleryBootstrap;
  try {
    bootstrap = JSON.parse(bootstrapEl.textContent || '{}') as GalleryBootstrap;
  } catch {
    return;
  }

  const state = {
    q: bootstrap.params.q || '',
    author: bootstrap.params.author || '',
    sources: new Set<SourceId>(bootstrap.result.activeSources || ['wallhaven']),
    sort: (bootstrap.params.sort || 'latest') as SortOption,
    topRange: (bootstrap.params.topRange || '1M') as TopRange,
    minRes: (bootstrap.params.minRes || '') as MinResolutionFilter,
    ratio: (bootstrap.params.ratio || '') as AspectRatioFilter,
    category: (bootstrap.params.category || 'all') as CategoryFilter,
    color: bootstrap.params.color || '',
    purity: (bootstrap.params.purity ?? 25) as PurityLevel,
    page: bootstrap.result.page || 1,
    seed: bootstrap.result.seed || '',
    hasMore: Boolean(bootstrap.result.hasMore),
    loading: false,
    items: [...(bootstrap.result.items || [])],
    sourceStatuses: (bootstrap.result.sources || []) as SourceStatus[],
  };

  let abortCtrl: AbortController | null = null;
  let emptyPagesInRow = 0;
  let lastAutoLoadAt = 0;
  let autoLoadTimer: number | null = null;

  const CLIENT_CACHE_TTL_MS = 15 * 60 * 1000;
  const CLIENT_CACHE_MAX = 80;
  const clientSearchCache = new Map<string, { data: AggregatedSearchResult; expiresAt: number }>();

  function getCachedSearch(key: string): AggregatedSearchResult | undefined {
    const entry = clientSearchCache.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      clientSearchCache.delete(key);
      return undefined;
    }
    clientSearchCache.delete(key);
    clientSearchCache.set(key, entry);
    return entry.data;
  }

  function setCachedSearch(key: string, data: AggregatedSearchResult): void {
    if (clientSearchCache.has(key)) {
      clientSearchCache.delete(key);
    } else if (clientSearchCache.size >= CLIENT_CACHE_MAX) {
      const oldest = clientSearchCache.keys().next().value;
      if (oldest !== undefined) clientSearchCache.delete(oldest);
    }
    clientSearchCache.set(key, { data, expiresAt: Date.now() + CLIENT_CACHE_TTL_MS });
  }

  const sentinel = document.getElementById('scroll-sentinel');
  const loadMoreBtn = document.getElementById('load-more-btn') as HTMLButtonElement | null;
  const loadingIndicator = document.getElementById('loading-indicator');
  const emptyState = document.getElementById('empty-state');
  const warningsBar = document.getElementById('warnings-bar');
  const resultsCount = document.getElementById('results-count');
  const sortSelect = document.getElementById('filter-sort') as HTMLSelectElement | null;
  const topRangeWrap = document.getElementById('filter-toprange-wrap');
  const topRangeSelect = document.getElementById('filter-toprange') as HTMLSelectElement | null;
  const minResSelect = document.getElementById('filter-minres') as HTMLSelectElement | null;
  const ratioSelect = document.getElementById('filter-ratio') as HTMLSelectElement | null;
  const categorySelect = document.getElementById('filter-category') as HTMLSelectElement | null;
  const colorToggleBtn = document.getElementById('color-picker-toggle');
  const colorPopover = document.getElementById('color-picker-popover');
  const colorSwatchPreview = document.getElementById('color-swatch-preview');
  const colorLabel = document.getElementById('color-picker-label');
  const resetBtn = document.getElementById('reset-filters-btn');
  const activeAuthorChip = document.getElementById('active-author-chip');
  const activeAuthorName = document.getElementById('active-author-name');
  const clearAuthorBtn = document.getElementById('clear-author-btn');
  const shuffleBtn = document.getElementById('shuffle-random-btn');
  const widthToggleBtn = document.getElementById('width-toggle-btn');
  const gapToggleBtn = document.getElementById('gap-toggle-btn');
  const puritySlider = document.getElementById('purity-slider') as HTMLInputElement | null;
  const purityReadout = document.getElementById('purity-readout');
  const cardSizeSlider = document.getElementById('card-size-slider') as HTMLInputElement | null;
  const cardSizeReadout = document.getElementById('card-size-readout');
  const searchForm = document.getElementById('global-search-form') as HTMLFormElement | null;
  const searchInput = document.getElementById('global-search-input') as HTMLInputElement | null;

  wallpaperModal.init();
  wallpaperModal.setList(state.items);

  function applyCardSize(px: number) {
    const clamped = Math.min(440, Math.max(170, Math.round(px)));
    document.documentElement.style.setProperty('--wall-card-min', `${clamped}px`);
    if (cardSizeSlider) cardSizeSlider.value = String(clamped);
    if (cardSizeReadout) cardSizeReadout.textContent = `${clamped}px`;
    try {
      localStorage.setItem(CARD_MIN_KEY, String(clamped));
    } catch {
      // ignore
    }
  }

  function applyWidthMode(mode: WidthMode) {
    const cfg = WIDTH_MODE_MAP[mode] || WIDTH_MODE_MAP.full;
    document.documentElement.style.setProperty('--page-max-w', cfg.maxW);
    if (widthToggleBtn) widthToggleBtn.textContent = cfg.label;
    try {
      localStorage.setItem(WIDTH_MODE_KEY, mode);
    } catch {
      // ignore
    }
  }

  function applyGapMode(mode: GapMode) {
    const cfg = GAP_MODE_MAP[mode] || GAP_MODE_MAP.tight;
    document.documentElement.style.setProperty('--wall-grid-gap', cfg.gap);
    document.documentElement.classList.toggle('wall-gap-none', mode === 'none');
    if (gapToggleBtn) gapToggleBtn.textContent = cfg.label;
    try {
      localStorage.setItem(GAP_MODE_KEY, mode);
    } catch {
      // ignore
    }
  }

  let currentCardMin = 260;
  let currentWidthMode: WidthMode = 'full';
  let currentGapMode: GapMode = 'tight';
  try {
    const savedCard = Number.parseInt(localStorage.getItem(CARD_MIN_KEY) || '', 10);
    if (Number.isFinite(savedCard) && savedCard >= 170 && savedCard <= 440) {
      currentCardMin = savedCard;
    }
    const savedWidth = localStorage.getItem(WIDTH_MODE_KEY) as WidthMode | null;
    if (savedWidth && savedWidth in WIDTH_MODE_MAP) {
      currentWidthMode = savedWidth;
    }
    const savedGap = localStorage.getItem(GAP_MODE_KEY) as GapMode | null;
    if (savedGap && savedGap in GAP_MODE_MAP) {
      currentGapMode = savedGap;
    }
  } catch {
    // ignore
  }
  applyCardSize(currentCardMin);
  applyWidthMode(currentWidthMode);
  applyGapMode(currentGapMode);

  cardSizeSlider?.addEventListener('input', () => {
    const val = Number.parseInt(cardSizeSlider.value, 10);
    if (Number.isFinite(val)) {
      applyCardSize(val);
      requestAnimationFrame(() => maybeLoadNextPage());
    }
  });

  widthToggleBtn?.addEventListener('click', () => {
    const order: WidthMode[] = ['full', 'wide', 'centered'];
    const next = order[(order.indexOf(currentWidthMode) + 1) % order.length];
    currentWidthMode = next;
    applyWidthMode(currentWidthMode);
    requestAnimationFrame(() => maybeLoadNextPage());
  });

  gapToggleBtn?.addEventListener('click', () => {
    const order: GapMode[] = ['tight', 'none', 'normal'];
    const next = order[(order.indexOf(currentGapMode) + 1) % order.length];
    currentGapMode = next;
    applyGapMode(currentGapMode);
  });

  function updateCountLabel() {
    if (!resultsCount) return;
    resultsCount.textContent = `${state.items.length} loaded`;
  }

  function updatePurityUI(level: PurityLevel) {
    const meta = PURITY_META[level] || PURITY_META[25];
    if (puritySlider) {
      puritySlider.value = String(level);
    }
    if (purityReadout) {
      purityReadout.textContent = meta.label;
      purityReadout.className = `min-w-[66px] text-right font-mono text-[10px] font-semibold ${meta.colorClass}`;
    }
  }

  function updateColorButtonUI() {
    if (colorSwatchPreview) {
      if (state.color) {
        colorSwatchPreview.style.backgroundColor = state.color;
        colorSwatchPreview.classList.remove('bg-gradient-to-tr');
      } else {
        colorSwatchPreview.style.backgroundColor = '';
        colorSwatchPreview.classList.add('bg-gradient-to-tr');
      }
    }
    if (colorLabel) {
      colorLabel.textContent = state.color ? state.color.toUpperCase() : 'Color';
    }
    document.querySelectorAll<HTMLButtonElement>('[data-palette-color]').forEach((btn) => {
      const hex = btn.dataset.paletteColor || '';
      const active = hex.toLowerCase() === state.color.toLowerCase();
      btn.classList.toggle('ring-2', active);
      btn.classList.toggle('ring-white', active);
      btn.classList.toggle('scale-110', active);
    });
  }

  function updateSourceChipsUI() {
    document.querySelectorAll<HTMLButtonElement>('[data-source-chip]').forEach((chip) => {
      const id = chip.dataset.sourceChip as SourceId;
      const active = state.sources.has(id);
      chip.setAttribute('aria-pressed', String(active));
      chip.classList.toggle('border-cyan-400/55', active);
      chip.classList.toggle('bg-cyan-500/15', active);
      chip.classList.toggle('text-cyan-200', active);
      chip.classList.toggle('border-white/10', !active);
      chip.classList.toggle('bg-surface-850', !active);
      chip.classList.toggle('text-zinc-400', !active);
    });
  }

  function updateSortSpecificUI() {
    if (topRangeWrap) {
      const showTopRange = state.sort === 'toplist';
      topRangeWrap.classList.toggle('hidden', !showTopRange);
      topRangeWrap.classList.toggle('flex', showTopRange);
    }
    if (shuffleBtn) {
      const showShuffle = state.sort === 'random';
      shuffleBtn.classList.toggle('hidden', !showShuffle);
      shuffleBtn.classList.toggle('inline-flex', showShuffle);
    }
  }

  let warningAutoHideTimer: number | null = null;

  function wireWarningDismiss() {
    if (!warningsBar) return;
    warningsBar.querySelectorAll<HTMLButtonElement>('[data-dismiss-warning]').forEach((btn) => {
      btn.addEventListener('click', () => {
        btn.closest('[data-warning-item]')?.remove();
        if (warningsBar.querySelectorAll('[data-warning-item]').length === 0) {
          warningsBar.classList.add('hidden');
          warningsBar.classList.remove('flex');
        }
      });
    });
  }

  function renderWarnings(warnings: Array<{ source: SourceId; message: string }>) {
    if (!warningsBar) return;
    if (warningAutoHideTimer !== null) {
      window.clearTimeout(warningAutoHideTimer);
      warningAutoHideTimer = null;
    }
    if (!warnings || warnings.length === 0) {
      warningsBar.classList.add('hidden');
      warningsBar.classList.remove('flex');
      warningsBar.innerHTML = '';
      return;
    }
    warningsBar.classList.remove('hidden');
    warningsBar.classList.add('flex');
    warningsBar.innerHTML = warnings
      .map(
        (w) => `
        <div
          data-warning-item
          class="pointer-events-auto flex items-center justify-between gap-3 rounded-lg border border-amber-400/40 bg-surface-950/92 px-3.5 py-2.5 text-xs text-amber-200 shadow-2xl backdrop-blur-md"
        >
          <div class="flex min-w-0 items-center gap-2">
            <span class="h-2 w-2 shrink-0 rounded-full bg-amber-400"></span>
            <span class="shrink-0 font-semibold uppercase text-amber-300">${escapeHtml(w.source)}:</span>
            <span class="truncate">${escapeHtml(w.message)}</span>
          </div>
          <button
            type="button"
            data-dismiss-warning
            aria-label="Dismiss notice"
            class="shrink-0 rounded p-0.5 text-amber-300/70 transition hover:bg-amber-400/15 hover:text-amber-100"
          >
            <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
      `,
      )
      .join('');
    wireWarningDismiss();

    warningAutoHideTimer = window.setTimeout(() => {
      warningsBar.classList.add('hidden');
      warningsBar.classList.remove('flex');
    }, 9000);
  }

  function handleOpen(wp: Wallpaper) {
    wallpaperModal.open(wp, state.items);
  }

  function handleToggleFav(wp: Wallpaper) {
    const added = toggleFavorite(wp);
    showToast(added ? 'Added to Favorites' : 'Removed from Favorites', added ? 'success' : 'info');
    syncCardFavoriteState(grid!);
  }

  function updateAuthorUI(animate = false) {
    if (!activeAuthorChip || !activeAuthorName) return;
    const hasAuthor = Boolean(state.author);
    activeAuthorChip.classList.toggle('hidden', !hasAuthor);
    activeAuthorChip.classList.toggle('inline-flex', hasAuthor);
    activeAuthorName.textContent = state.author;
    if (hasAuthor && animate) {
      activeAuthorChip.classList.remove('author-chip-enter');
      void activeAuthorChip.offsetWidth;
      activeAuthorChip.classList.add('author-chip-enter');
    } else if (!hasAuthor) {
      activeAuthorChip.classList.remove('author-chip-enter');
    }
  }

  let animateNextResults = false;

  async function transitionToAuthor(source: SourceId, author: string) {
    const cleanAuthor = author.trim().replace(/^@/, '');
    if (!cleanAuthor) return;

    state.author = cleanAuthor;
    state.q = '';
    state.sources = new Set<SourceId>([source]);
    if (searchInput) searchInput.value = '';

    updateSourceChipsUI();
    updateAuthorUI(true);
    document.title = `By ${cleanAuthor} — WallAstro`;
    window.scrollTo({ top: 0, behavior: 'smooth' });

    animateNextResults = true;
    if (grid) {
      grid.classList.remove('grid-author-enter');
      grid.classList.add('grid-transitioning');
    }
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!reduced) {
      await new Promise((resolve) => window.setTimeout(resolve, 180));
    }
    await fetchPage(1, true);
    if (grid) {
      grid.classList.remove('grid-transitioning');
    }
  }

  function buildQueryParams(page: number): URLSearchParams {
    const sp = new URLSearchParams();
    if (state.q) sp.set('q', state.q);
    if (state.author) sp.set('author', state.author);
    if (state.sources.size > 0) sp.set('sources', Array.from(state.sources).join(','));
    if (state.sort && state.sort !== 'latest') sp.set('sort', state.sort);
    if (state.sort === 'toplist' && state.topRange) sp.set('topRange', state.topRange);
    if (state.minRes) sp.set('minRes', state.minRes);
    if (state.ratio) sp.set('ratio', state.ratio);
    if (state.category && state.category !== 'all') sp.set('category', state.category);
    if (state.color) sp.set('color', state.color.replace(/^#/, ''));
    if (state.purity !== 25) sp.set('purity', String(state.purity));
    if (page > 1) sp.set('page', String(page));
    if (state.sort === 'random' && state.seed && page > 1) sp.set('seed', state.seed);
    return sp;
  }

  function syncBrowserUrl() {
    const sp = buildQueryParams(1);
    const qs = sp.toString();
    const nextUrl = qs ? `/?${qs}` : '/';
    window.history.replaceState(null, '', nextUrl);
  }

  function appendCards(items: Wallpaper[], _pageNum: number, isReset: boolean) {
    if (!grid) return;
    if (isReset) {
      grid.innerHTML = '';
    }

    const frag = document.createDocumentFragment();
    for (const wp of items) {
      frag.appendChild(
        createWallpaperCardElement(wp, {
          onOpen: handleOpen,
          onToggleFav: handleToggleFav,
        }),
      );
    }
    grid.appendChild(frag);
  }

  function showSkeletons(count = 18) {
    if (!grid) return;
    grid.innerHTML = Array.from({ length: count })
      .map(
        () =>
          '<div class="shimmer aspect-[3/2] rounded-lg border border-white/6"></div>',
      )
      .join('');
  }

  function isSentinelNearViewport(): boolean {
    if (!sentinel) return false;
    const rect = sentinel.getBoundingClientRect();
    return rect.top <= window.innerHeight + 750;
  }

  function maybeLoadNextPage(): void {
    if (!state.hasMore || state.loading || state.items.length === 0) return;
    if (emptyPagesInRow >= 3) return;
    if (!isSentinelNearViewport()) return;

    const elapsed = Date.now() - lastAutoLoadAt;
    if (elapsed < 450) {
      if (autoLoadTimer !== null) window.clearTimeout(autoLoadTimer);
      autoLoadTimer = window.setTimeout(() => {
        autoLoadTimer = null;
        maybeLoadNextPage();
      }, 450 - elapsed);
      return;
    }
    lastAutoLoadAt = Date.now();
    fetchPage(state.page + 1, false);
  }

  async function fetchPage(page: number, reset: boolean) {
    if (state.loading && !reset) return;
    if (abortCtrl) abortCtrl.abort();
    const currentCtrl = new AbortController();
    abortCtrl = currentCtrl;

    state.loading = true;
    if (reset) {
      state.page = 1;
      state.seed = '';
      state.items = [];
      emptyPagesInRow = 0;
      emptyState?.classList.add('hidden');
      showSkeletons();
      syncBrowserUrl();
    } else {
      loadingIndicator?.classList.remove('hidden');
      loadingIndicator?.classList.add('flex');
      if (loadMoreBtn) loadMoreBtn.disabled = true;
    }

    try {
      const sp = buildQueryParams(page);
      const cacheKey = sp.toString();
      const cacheable = !(state.sort === 'random' && !state.seed);
      let data = cacheable ? getCachedSearch(cacheKey) : undefined;

      if (!data) {
        const res = await fetch(`/api/wallpapers?${cacheKey}`, {
          signal: currentCtrl.signal,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        data = (await res.json()) as AggregatedSearchResult;
        if (abortCtrl !== currentCtrl) return;
        if (cacheable && (data.items?.length || 0) > 0) {
          setCachedSearch(cacheKey, data);
        }
      }

      const existingUids = new Set(state.items.map((i) => i.uid));
      const freshItems = (data.items || []).filter((i) => !existingUids.has(i.uid));

      if (reset) {
        state.items = freshItems;
        emptyPagesInRow = 0;
        if (animateNextResults && grid) {
          animateNextResults = false;
          grid.classList.remove('grid-author-enter');
          void grid.offsetWidth;
          grid.classList.add('grid-author-enter');
          window.setTimeout(() => grid.classList.remove('grid-author-enter'), 650);
        }
      } else {
        state.items.push(...freshItems);
        emptyPagesInRow = freshItems.length === 0 ? emptyPagesInRow + 1 : 0;
      }

      state.page = data.page || page;
      state.hasMore = Boolean(data.hasMore) && emptyPagesInRow < 3;
      if (data.seed) state.seed = data.seed;

      wallpaperModal.setList(state.items);
      appendCards(freshItems, state.page, reset);
      renderWarnings(data.warnings || []);
      updateCountLabel();

      if (state.items.length === 0) {
        emptyState?.classList.remove('hidden');
      } else {
        emptyState?.classList.add('hidden');
      }

      if (loadMoreBtn) {
        loadMoreBtn.classList.toggle('hidden', !state.hasMore || state.items.length === 0);
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
      showToast('Failed to load wallpapers. Please try again.', 'error');
      if (reset && state.items.length === 0) {
        if (grid) grid.innerHTML = '';
        emptyState?.classList.remove('hidden');
      }
    } finally {
      if (abortCtrl === currentCtrl) {
        state.loading = false;
        loadingIndicator?.classList.add('hidden');
        loadingIndicator?.classList.remove('flex');
        if (loadMoreBtn) loadMoreBtn.disabled = false;
        // Re-check sentinel immediately so wide viewports / post-filter resets keep loading seamlessly
        requestAnimationFrame(() => maybeLoadNextPage());
      }
    }
  }

  // Hydrate initial SSR cards seamlessly
  const ssrCards = grid.querySelectorAll<HTMLElement>('.wall-card[data-uid]');
  const itemByUid = new Map(state.items.map((wp) => [wp.uid, wp]));
  ssrCards.forEach((card) => {
    const uid = card.dataset.uid;
    const wp = uid ? itemByUid.get(uid) : undefined;
    if (!wp) return;

    const img = card.querySelector('img');
    const shimmer = card.querySelector('[data-shimmer]');
    if (img) {
      const reveal = () => {
        img.classList.remove('opacity-0');
        shimmer?.remove();
      };
      if (img.complete && img.naturalWidth > 0) {
        reveal();
      } else {
        img.addEventListener('load', reveal, { once: true });
        img.addEventListener('error', () => {
          if (img.dataset.retried !== '1' && wp.previewUrl && img.src !== wp.previewUrl) {
            img.dataset.retried = '1';
            img.src = wp.previewUrl;
            return;
          }
          card.remove();
        });
      }
    }

    attachCardContextMenu(card, wp);
    card.addEventListener('click', () => handleOpen(wp));
    card.querySelector('[data-download-btn]')?.addEventListener('click', (e) => {
      e.stopPropagation();
    });
    card.querySelector('[data-fav-btn]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      handleToggleFav(wp);
    });
  });

  syncCardFavoriteState(grid);
  wireWarningDismiss();
  updateSourceChipsUI();
  updateSortSpecificUI();
  updateColorButtonUI();
  updatePurityUI(state.purity);
  updateAuthorUI(Boolean(state.author));
  if (!(state.sort === 'random' && !state.seed) && state.items.length > 0) {
    setCachedSearch(buildQueryParams(state.page).toString(), bootstrap.result);
  }
  if (state.author && grid) {
    grid.classList.add('grid-author-enter');
    window.setTimeout(() => grid.classList.remove('grid-author-enter'), 650);
  }
  updateCountLabel();

  // Restore saved purity preference if URL didn't explicitly specify ?purity=
  if (!new URLSearchParams(window.location.search).has('purity')) {
    try {
      const savedPurity = Number.parseInt(localStorage.getItem(PURITY_KEY) || '', 10) as PurityLevel;
      if (savedPurity in PURITY_META && savedPurity !== state.purity) {
        state.purity = savedPurity;
        updatePurityUI(savedPurity);
        fetchPage(1, true);
      }
    } catch {
      // ignore
    }
  }

  puritySlider?.addEventListener('input', () => {
    const val = Number.parseInt(puritySlider.value, 10) as PurityLevel;
    if (val in PURITY_META) {
      updatePurityUI(val);
    }
  });

  puritySlider?.addEventListener('change', () => {
    const val = Number.parseInt(puritySlider.value, 10) as PurityLevel;
    if (val in PURITY_META) {
      state.purity = val;
      updatePurityUI(val);
      try {
        localStorage.setItem(PURITY_KEY, String(val));
      } catch {
        // ignore
      }
      fetchPage(1, true);
    }
  });

  window.addEventListener(COLLECTIONS_EVENT, () => {
    syncCardFavoriteState(grid);
  });

  // Source toggles
  document.querySelectorAll<HTMLButtonElement>('[data-source-chip]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const id = chip.dataset.sourceChip as SourceId;
      if (state.sources.has(id)) {
        if (state.sources.size === 1) {
          showToast('Keep at least one source selected.', 'info');
          return;
        }
        state.sources.delete(id);
      } else {
        state.sources.add(id);
      }
      updateSourceChipsUI();
      fetchPage(1, true);
    });
  });

  // Source preset buttons
  document.querySelectorAll<HTMLButtonElement>('[data-source-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const preset = btn.dataset.sourcePreset;
      let picked: SourceId[] = [];

      if (preset === 'all') {
        picked = state.sourceStatuses.map((s) => s.id);
      } else if (preset === 'curated') {
        picked = state.sourceStatuses.filter((s) => s.group === preset).map((s) => s.id);
      }

      if (picked.length === 0) return;
      state.sources = new Set(picked);
      updateSourceChipsUI();
      fetchPage(1, true);
    });
  });

  // Select controls
  sortSelect?.addEventListener('change', () => {
    state.sort = sortSelect.value as SortOption;
    updateSortSpecificUI();
    fetchPage(1, true);
  });

  topRangeSelect?.addEventListener('change', () => {
    state.topRange = topRangeSelect.value as TopRange;
    fetchPage(1, true);
  });

  minResSelect?.addEventListener('change', () => {
    state.minRes = minResSelect.value as MinResolutionFilter;
    fetchPage(1, true);
  });

  ratioSelect?.addEventListener('change', () => {
    state.ratio = ratioSelect.value as AspectRatioFilter;
    fetchPage(1, true);
  });

  categorySelect?.addEventListener('change', () => {
    state.category = categorySelect.value as CategoryFilter;
    fetchPage(1, true);
  });

  shuffleBtn?.addEventListener('click', () => {
    state.seed = '';
    fetchPage(1, true);
  });

  // Color palette popover
  colorToggleBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    colorPopover?.classList.toggle('hidden');
  });

  document.addEventListener('click', (e) => {
    if (
      colorPopover &&
      !colorPopover.classList.contains('hidden') &&
      !colorPopover.contains(e.target as Node) &&
      !colorToggleBtn?.contains(e.target as Node)
    ) {
      colorPopover.classList.add('hidden');
    }
  });

  document.querySelectorAll<HTMLButtonElement>('[data-palette-color]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const hex = btn.dataset.paletteColor || '';
      state.color = state.color.toLowerCase() === hex.toLowerCase() ? '' : hex;
      updateColorButtonUI();
      colorPopover?.classList.add('hidden');
      fetchPage(1, true);
    });
  });

  document.getElementById('clear-color-btn')?.addEventListener('click', () => {
    state.color = '';
    updateColorButtonUI();
    colorPopover?.classList.add('hidden');
    fetchPage(1, true);
  });

  window.addEventListener(SELECT_AUTHOR_EVENT, (e) => {
    const { source, author } = (e as CustomEvent<SelectAuthorDetail>).detail;
    transitionToAuthor(source, author);
  });

  clearAuthorBtn?.addEventListener('click', () => {
    state.author = '';
    document.title = 'WallAstro — Multi-Source HD & 4K Wallpapers';
    updateAuthorUI();
    animateNextResults = true;
    fetchPage(1, true);
  });

  // Reset all filters
  resetBtn?.addEventListener('click', () => {
    state.q = '';
    state.author = '';
    state.sort = 'latest';
    state.topRange = '1M';
    state.minRes = '';
    state.ratio = '';
    state.category = 'all';
    state.color = '';
    state.purity = 25;
    state.seed = '';
    try {
      localStorage.setItem(PURITY_KEY, '25');
    } catch {
      // ignore
    }
    const defaults = state.sourceStatuses
      .filter((s) => s.defaultEnabled)
      .map((s) => s.id);
    state.sources = new Set(defaults.length > 0 ? defaults : ['wallhaven']);

    if (searchInput) searchInput.value = '';
    if (sortSelect) sortSelect.value = 'latest';
    if (topRangeSelect) topRangeSelect.value = '1M';
    if (minResSelect) minResSelect.value = '';
    if (ratioSelect) ratioSelect.value = '';
    if (categorySelect) categorySelect.value = 'all';

    updateSourceChipsUI();
    updateSortSpecificUI();
    updateColorButtonUI();
    updatePurityUI(25);
    updateAuthorUI();
    fetchPage(1, true);
  });

  // Intercept global search form on index page for instant AJAX search
  searchForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    state.q = searchInput?.value.trim() || '';
    fetchPage(1, true);
  });

  // Infinite scroll & fallback button
  loadMoreBtn?.addEventListener('click', () => {
    emptyPagesInRow = 0;
    if (state.hasMore && !state.loading) {
      fetchPage(state.page + 1, false);
    }
  });

  if (sentinel && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            maybeLoadNextPage();
          }
        }
      },
      { rootMargin: '750px 0px' },
    );
    observer.observe(sentinel);
  }

  window.addEventListener('scroll', maybeLoadNextPage, { passive: true });
  window.addEventListener('resize', maybeLoadNextPage, { passive: true });
  requestAnimationFrame(() => maybeLoadNextPage());
}
