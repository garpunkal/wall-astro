import type { Wallpaper } from '../types';
import {
  COLLECTIONS_EVENT,
  createCollection,
  FAVORITES_ID,
  getCollections,
  getCollectionsContaining,
  isFavorited,
  toggleFavorite,
  toggleInCollection,
} from './collections';
import { buildDownloadUrl, escapeHtml, formatBytesClient, showToast, SOURCE_META } from './ui-helpers';

export const SELECT_AUTHOR_EVENT = 'wallastro:select-author';

export interface SelectAuthorDetail {
  source: Wallpaper['source'];
  author: string;
}

class WallpaperModalController {
  private items: Wallpaper[] = [];
  private currentIndex = -1;
  private zoomed = false;
  private detailCache = new Map<string, Wallpaper>();
  private initialized = false;

  init(): void {
    if (this.initialized) return;
    const modal = document.getElementById('wallpaper-modal');
    if (!modal) return;
    this.initialized = true;

    modal.querySelector('[data-modal-backdrop]')?.addEventListener('click', () => this.close());
    modal.querySelector('[data-modal-close]')?.addEventListener('click', () => this.close());
    modal.querySelector('[data-modal-prev]')?.addEventListener('click', () => this.step(-1));
    modal.querySelector('[data-modal-next]')?.addEventListener('click', () => this.step(1));
    modal.querySelector('[data-modal-zoom]')?.addEventListener('click', () => this.toggleZoom());
    modal.querySelector('[data-modal-stage-img]')?.addEventListener('click', () => this.toggleZoom());

    modal.querySelector('[data-modal-fav]')?.addEventListener('click', () => {
      const wp = this.current();
      if (!wp) return;
      const added = toggleFavorite(wp);
      showToast(added ? 'Added to Favorites' : 'Removed from Favorites', added ? 'success' : 'info');
      this.renderCollectionsUI(wp);
    });

    modal.querySelector('[data-modal-copy-link]')?.addEventListener('click', async () => {
      const wp = this.current();
      if (!wp) return;
      const shareUrl = `${window.location.origin}/wallpaper/${wp.source}/${encodeURIComponent(wp.id)}`;
      try {
        await navigator.clipboard.writeText(shareUrl);
        showToast('Detail link copied to clipboard', 'success');
      } catch {
        showToast('Could not copy link', 'error');
      }
    });

    const newColForm = modal.querySelector<HTMLFormElement>('[data-modal-new-collection-form]');
    newColForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = newColForm.querySelector<HTMLInputElement>('input');
      const wp = this.current();
      if (!input || !wp) return;
      const created = createCollection(input.value);
      if (created) {
        toggleInCollection(created.id, wp);
        input.value = '';
        showToast(`Saved to "${created.name}"`, 'success');
        this.renderCollectionsUI(wp);
      }
    });

    window.addEventListener('keydown', (e) => {
      const modalEl = document.getElementById('wallpaper-modal');
      if (!modalEl || modalEl.classList.contains('hidden')) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (e.key === 'Escape') {
        this.close();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        this.step(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        this.step(1);
      } else if (e.key.toLowerCase() === 'f') {
        const wp = this.current();
        if (wp) {
          const added = toggleFavorite(wp);
          showToast(added ? 'Added to Favorites' : 'Removed from Favorites', added ? 'success' : 'info');
          this.renderCollectionsUI(wp);
        }
      } else if (e.key.toLowerCase() === 'd') {
        const dlBtn = modalEl.querySelector<HTMLAnchorElement>('[data-modal-download]');
        dlBtn?.click();
      }
    });

    modal.querySelector<HTMLAnchorElement>('[data-modal-author]')?.addEventListener('click', (e) => {
      const wp = this.current();
      if (!wp?.author) return;
      // On the gallery page, transition in-place instead of doing a full page reload
      if (document.getElementById('wallpaper-grid') && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
        e.preventDefault();
        const detail: SelectAuthorDetail = { source: wp.source, author: wp.author };
        this.closeAnimated(() => {
          window.dispatchEvent(new CustomEvent<SelectAuthorDetail>(SELECT_AUTHOR_EVENT, { detail }));
        });
      }
    });

    window.addEventListener(COLLECTIONS_EVENT, () => {
      const wp = this.current();
      if (wp) this.renderCollectionsUI(wp);
    });
  }

  setList(items: Wallpaper[]): void {
    this.items = items;
  }

  open(wallpaper: Wallpaper, list?: Wallpaper[]): void {
    this.init();
    if (list) this.items = list;
    const idx = this.items.findIndex((i) => i.uid === wallpaper.uid);
    if (idx >= 0) {
      this.currentIndex = idx;
    } else {
      this.items = [wallpaper, ...this.items];
      this.currentIndex = 0;
    }

    const modal = document.getElementById('wallpaper-modal');
    if (!modal) return;
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    document.body.style.overflow = 'hidden';

    this.zoomed = false;
    this.renderCurrent();
  }

  close(): void {
    const modal = document.getElementById('wallpaper-modal');
    if (!modal) return;
    modal.classList.remove('modal-closing');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    document.body.style.overflow = '';
    this.zoomed = false;
  }

  closeAnimated(onDone?: () => void): void {
    const modal = document.getElementById('wallpaper-modal');
    if (!modal || modal.classList.contains('hidden')) {
      onDone?.();
      return;
    }
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      this.close();
      onDone?.();
      return;
    }
    modal.classList.add('modal-closing');
    window.setTimeout(() => {
      this.close();
      onDone?.();
    }, 200);
  }

  step(delta: number): void {
    if (this.items.length <= 1) return;
    this.currentIndex = (this.currentIndex + delta + this.items.length) % this.items.length;
    this.zoomed = false;
    this.renderCurrent();
  }

  toggleZoom(): void {
    this.zoomed = !this.zoomed;
    const img = document.querySelector<HTMLImageElement>('[data-modal-stage-img]');
    const stage = document.querySelector<HTMLElement>('[data-modal-stage]');
    const zoomBtn = document.querySelector<HTMLButtonElement>('[data-modal-zoom]');
    if (!img || !stage) return;

    if (this.zoomed) {
      img.classList.remove('max-h-full', 'max-w-full', 'object-contain', 'cursor-zoom-in');
      img.classList.add('max-w-none', 'cursor-zoom-out');
      stage.classList.remove('items-center', 'justify-center', 'overflow-hidden');
      stage.classList.add('items-start', 'justify-start', 'overflow-auto');
      if (zoomBtn) zoomBtn.textContent = 'Fit Screen';
    } else {
      img.classList.add('max-h-full', 'max-w-full', 'object-contain', 'cursor-zoom-in');
      img.classList.remove('max-w-none', 'cursor-zoom-out');
      stage.classList.add('items-center', 'justify-center', 'overflow-hidden');
      stage.classList.remove('items-start', 'justify-start', 'overflow-auto');
      if (zoomBtn) zoomBtn.textContent = '100% Zoom';
    }
  }

  private current(): Wallpaper | null {
    if (this.currentIndex < 0 || this.currentIndex >= this.items.length) return null;
    const base = this.items[this.currentIndex];
    return this.detailCache.get(base.uid) || base;
  }

  private async renderCurrent(): Promise<void> {
    const base = this.items[this.currentIndex];
    if (!base) return;
    const wp = this.detailCache.get(base.uid) || base;
    this.paint(wp);

    if (!wp.detailsLoaded) {
      try {
        const res = await fetch(`/api/wallpaper/${wp.source}/${encodeURIComponent(wp.id)}`);
        if (!res.ok) return;
        const enriched = (await res.json()) as Wallpaper;
        this.detailCache.set(wp.uid, enriched);
        this.items[this.currentIndex] = enriched;
        if (this.current()?.uid === enriched.uid) {
          this.paint(enriched);
        }
      } catch {
        // Keep base data gracefully
      }
    }
  }

  private paint(wp: Wallpaper): void {
    const modal = document.getElementById('wallpaper-modal');
    if (!modal) return;

    const img = modal.querySelector<HTMLImageElement>('[data-modal-stage-img]');
    const loader = modal.querySelector<HTMLElement>('[data-modal-img-loader]');
    const stage = modal.querySelector<HTMLElement>('[data-modal-stage]');
    const zoomBtn = modal.querySelector<HTMLButtonElement>('[data-modal-zoom]');

    if (img && stage) {
      img.classList.add('max-h-full', 'max-w-full', 'object-contain', 'cursor-zoom-in', 'opacity-0');
      img.classList.remove('max-w-none', 'cursor-zoom-out');
      stage.classList.add('items-center', 'justify-center', 'overflow-hidden');
      stage.classList.remove('items-start', 'justify-start', 'overflow-auto');
      if (zoomBtn) zoomBtn.textContent = '100% Zoom';
      loader?.classList.remove('hidden');

      const nextSrc = wp.previewUrl || wp.fullUrl || wp.thumbUrl;
      img.alt = wp.title;
      img.onload = () => {
        img.classList.remove('opacity-0');
        loader?.classList.add('hidden');
      };
      img.onerror = () => {
        if (img.src !== wp.thumbUrl) {
          img.src = wp.thumbUrl;
        }
        img.classList.remove('opacity-0');
        loader?.classList.add('hidden');
      };
      img.src = nextSrc;
    }

    const meta = SOURCE_META[wp.source] || SOURCE_META.wallhaven;
    const sourceBadge = modal.querySelector<HTMLElement>('[data-modal-source]');
    if (sourceBadge) {
      sourceBadge.textContent = meta.label;
      sourceBadge.className = `inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${meta.badgeClass}`;
    }

    const titleEl = modal.querySelector<HTMLElement>('[data-modal-title]');
    if (titleEl) titleEl.textContent = wp.title;

    const resEl = modal.querySelector<HTMLElement>('[data-modal-resolution]');
    if (resEl) resEl.textContent = wp.width && wp.height ? `${wp.width} × ${wp.height}` : 'Unknown';

    const ratioEl = modal.querySelector<HTMLElement>('[data-modal-ratio]');
    if (ratioEl) ratioEl.textContent = wp.ratioLabel || '—';

    const sizeEl = modal.querySelector<HTMLElement>('[data-modal-size]');
    if (sizeEl) sizeEl.textContent = formatBytesClient(wp.fileSize);

    const typeEl = modal.querySelector<HTMLElement>('[data-modal-type]');
    if (typeEl) typeEl.textContent = wp.fileType || 'IMG';

    const authorWrap = modal.querySelector<HTMLElement>('[data-modal-author-wrap]');
    const authorEl = modal.querySelector<HTMLAnchorElement>('[data-modal-author]');
    if (authorWrap && authorEl) {
      if (wp.author) {
        authorWrap.classList.remove('hidden');
        authorEl.textContent = wp.author;
        authorEl.href = `/?sources=${encodeURIComponent(wp.source)}&author=${encodeURIComponent(wp.author)}`;
        authorEl.title = `View more wallpapers by ${wp.author}`;
      } else {
        authorWrap.classList.add('hidden');
      }
    }

    const statsEl = modal.querySelector<HTMLElement>('[data-modal-stats]');
    if (statsEl) {
      const parts: string[] = [];
      if (typeof wp.views === 'number') parts.push(`${wp.views.toLocaleString()} views`);
      if (typeof wp.favorites === 'number') parts.push(`${wp.favorites.toLocaleString()} score/favs`);
      statsEl.textContent = parts.join(' · ') || 'Public feed';
    }

    const dlBtn = modal.querySelector<HTMLAnchorElement>('[data-modal-download]');
    if (dlBtn) {
      dlBtn.href = buildDownloadUrl(wp);
    }

    const origLink = modal.querySelector<HTMLAnchorElement>('[data-modal-original]');
    if (origLink) {
      origLink.href = wp.sourceUrl;
      origLink.textContent = `View on ${meta.label} ↗`;
    }

    const detailLink = modal.querySelector<HTMLAnchorElement>('[data-modal-page-link]');
    if (detailLink) detailLink.href = `/wallpaper/${wp.source}/${encodeURIComponent(wp.id)}`;

    // Color palette swatches
    const colorsWrap = modal.querySelector<HTMLElement>('[data-modal-colors-wrap]');
    const colorsEl = modal.querySelector<HTMLElement>('[data-modal-colors]');
    if (colorsWrap && colorsEl) {
      if (wp.colors && wp.colors.length > 0) {
        colorsWrap.classList.remove('hidden');
        colorsEl.innerHTML = wp.colors
          .map(
            (hex) => `
            <div class="group/swatch relative flex-1">
              <button
                type="button"
                data-swatch-hex="${escapeHtml(hex)}"
                title="Filter by ${escapeHtml(hex)} (Shift+click to copy)"
                class="h-8 w-full rounded-md border border-white/15 transition hover:scale-105 hover:border-white/50"
                style="background-color: ${escapeHtml(hex)}"
              ></button>
              <span class="mt-1 block text-center font-mono text-[10px] text-zinc-400">${escapeHtml(hex)}</span>
            </div>
          `,
          )
          .join('');
        colorsEl.querySelectorAll<HTMLButtonElement>('[data-swatch-hex]').forEach((btn) => {
          btn.addEventListener('click', async (e) => {
            const hex = btn.dataset.swatchHex || '';
            if (e.shiftKey) {
              try {
                await navigator.clipboard.writeText(hex);
                showToast(`Copied ${hex}`, 'success');
              } catch {
                showToast(hex);
              }
              return;
            }
            window.location.href = `/?color=${encodeURIComponent(hex.replace(/^#/, ''))}`;
          });
        });
      } else {
        colorsWrap.classList.add('hidden');
      }
    }

    // Tags
    const tagsEl = modal.querySelector<HTMLElement>('[data-modal-tags]');
    if (tagsEl) {
      if (!wp.detailsLoaded && wp.tags.length === 0) {
        tagsEl.innerHTML = '<span class="text-xs text-zinc-500">Loading tags…</span>';
      } else if (wp.tags.length === 0) {
        tagsEl.innerHTML = '<span class="text-xs text-zinc-500">No tags listed</span>';
      } else {
        tagsEl.innerHTML = wp.tags
          .slice(0, 18)
          .map(
            (tag) => `
            <a
              href="/?q=${encodeURIComponent(tag)}"
              class="rounded-md border border-white/10 bg-surface-800 px-2 py-1 text-xs text-zinc-300 transition hover:border-cyan-400/40 hover:bg-cyan-500/10 hover:text-cyan-200"
            >#${escapeHtml(tag)}</a>
          `,
          )
          .join('');
      }
    }

    // Counter
    const counter = modal.querySelector<HTMLElement>('[data-modal-counter]');
    if (counter) {
      counter.textContent =
        this.items.length > 1 ? `${this.currentIndex + 1} / ${this.items.length}` : '1 / 1';
    }

    this.renderCollectionsUI(wp);
  }

  private renderCollectionsUI(wp: Wallpaper): void {
    const modal = document.getElementById('wallpaper-modal');
    if (!modal) return;

    const favBtn = modal.querySelector<HTMLButtonElement>('[data-modal-fav]');
    const faved = isFavorited(wp.uid);
    if (favBtn) {
      favBtn.className = `flex flex-1 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
        faved
          ? 'border-rose-400/50 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30'
          : 'border-white/10 bg-surface-800 text-zinc-200 hover:border-rose-400/40 hover:text-rose-200'
      }`;
      favBtn.innerHTML = `
        <svg class="h-4 w-4" viewBox="0 0 24 24" fill="${faved ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2">
          <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>
        </svg>
        <span>${faved ? 'Favorited' : 'Favorite'}</span>
      `;
    }

    const colList = modal.querySelector<HTMLElement>('[data-modal-collections-list]');
    if (colList) {
      const cols = getCollections().filter((c) => c.id !== FAVORITES_ID);
      const memberIds = new Set(getCollectionsContaining(wp.uid));
      if (cols.length === 0) {
        colList.innerHTML =
          '<p class="text-[11px] text-zinc-500">Create a custom collection below to organize wallpapers.</p>';
      } else {
        colList.innerHTML = cols
          .map((col) => {
            const active = memberIds.has(col.id);
            return `
              <button
                type="button"
                data-col-toggle="${escapeHtml(col.id)}"
                class="flex w-full items-center justify-between rounded-md border px-2.5 py-1.5 text-xs transition ${
                  active
                    ? 'border-cyan-400/45 bg-cyan-500/15 text-cyan-200'
                    : 'border-white/8 bg-surface-850 text-zinc-300 hover:border-white/20'
                }"
              >
                <span class="truncate">${escapeHtml(col.name)}</span>
                <span class="font-mono text-[10px] ${active ? 'text-cyan-300' : 'text-zinc-500'}">
                  ${active ? '✓ Saved' : `+ Add (${col.items.length})`}
                </span>
              </button>
            `;
          })
          .join('');

        colList.querySelectorAll<HTMLButtonElement>('[data-col-toggle]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const colId = btn.dataset.colToggle;
            if (!colId) return;
            const added = toggleInCollection(colId, wp);
            const col = getCollections().find((c) => c.id === colId);
            showToast(
              added ? `Added to "${col?.name}"` : `Removed from "${col?.name}"`,
              added ? 'success' : 'info',
            );
            this.renderCollectionsUI(wp);
          });
        });
      }
    }
  }
}

export const wallpaperModal = new WallpaperModalController();
