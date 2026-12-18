import type { SourceId, Wallpaper } from '../types';
import { isFavorited } from './collections';

export const SOURCE_META: Record<
  SourceId,
  { label: string; short: string; badgeClass: string }
> = {
  wallhaven: {
    label: 'Wallhaven',
    short: 'WH',
    badgeClass: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/30',
  },
  wallpaperhub: {
    label: 'WallpaperHub',
    short: 'HUB',
    badgeClass: 'bg-blue-500/20 text-blue-300 border-blue-400/30',
  },
  wallpaperscom: {
    label: 'Wallpapers.com',
    short: 'WCOM',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-400/30',
  },
  spotlight: {
    label: 'Win Spotlight',
    short: 'WIN',
    badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-400/30',
  },
};

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export function buildDownloadUrl(wp: Wallpaper): string {
  const ext = (wp.fileType || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
  const filename = `wallastro-${wp.source}-${wp.id}-${wp.width}x${wp.height}.${ext}`;
  return `/api/download?url=${encodeURIComponent(wp.fullUrl)}&filename=${encodeURIComponent(filename)}`;
}

export function formatBytesClient(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  let val = bytes;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val.toFixed(val >= 10 || idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function showToast(message: string, tone: 'info' | 'success' | 'error' = 'info'): void {
  const root = document.getElementById('toast-root');
  if (!root) return;

  const el = document.createElement('div');
  const toneClasses =
    tone === 'success'
      ? 'border-emerald-400/40 bg-surface-850/95 text-emerald-200'
      : tone === 'error'
        ? 'border-rose-400/40 bg-surface-850/95 text-rose-200'
        : 'border-cyan-400/35 bg-surface-850/95 text-zinc-100';

  el.className = `pointer-events-auto flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium shadow-xl backdrop-blur-md transition-all duration-200 translate-y-2 opacity-0 ${toneClasses}`;
  el.textContent = message;
  root.appendChild(el);

  requestAnimationFrame(() => {
    el.classList.remove('translate-y-2', 'opacity-0');
  });

  setTimeout(() => {
    el.classList.add('translate-y-2', 'opacity-0');
    setTimeout(() => el.remove(), 220);
  }, 2400);
}

export function createWallpaperCardElement(
  wp: Wallpaper,
  options?: { onOpen?: (wp: Wallpaper) => void; onToggleFav?: (wp: Wallpaper) => void; removeLabel?: string; onRemove?: (wp: Wallpaper) => void },
): HTMLElement {
  const article = document.createElement('article');
  article.className = 'wall-card group relative aspect-[3/2] cursor-pointer select-none';
  article.dataset.uid = wp.uid;
  article.dataset.source = wp.source;

  const meta = SOURCE_META[wp.source] || SOURCE_META.wallhaven;
  const faved = isFavorited(wp.uid);
  const resText = wp.width && wp.height ? `${wp.width}×${wp.height}` : wp.ratioLabel;
  const is4k = wp.width >= 3840;
  const isPng = wp.fileType === 'PNG';

  article.innerHTML = `
    <div class="shimmer absolute inset-0" data-shimmer></div>
    <img
      src="${escapeHtml(wp.thumbUrl)}"
      alt="${escapeHtml(wp.title)}"
      loading="lazy"
      decoding="async"
      referrerpolicy="no-referrer"
      class="relative z-[1] h-full w-full object-cover opacity-0"
    />
    <div class="pointer-events-none absolute inset-x-0 top-0 z-[2] flex items-start justify-between p-2 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
      <div class="flex items-center gap-1">
        <span class="rounded border px-1.5 py-0.5 text-[10px] font-semibold tracking-wider uppercase backdrop-blur-md ${meta.badgeClass}">
          ${escapeHtml(meta.short)}
        </span>
        ${is4k ? '<span class="rounded border border-amber-400/40 bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-200 backdrop-blur-md">4K</span>' : ''}
        ${isPng ? '<span class="rounded border border-white/15 bg-black/55 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-200 backdrop-blur-md">PNG</span>' : ''}
      </div>
      <div class="pointer-events-auto flex items-center gap-1">
        ${
          options?.onRemove
            ? `<button type="button" data-remove-btn title="${escapeHtml(options.removeLabel || 'Remove')}" class="flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-black/65 text-zinc-300 backdrop-blur-md transition hover:border-rose-400/50 hover:bg-rose-500/25 hover:text-rose-200">
                <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18M6 6l12 12"/></svg>
              </button>`
            : ''
        }
        <button
          type="button"
          data-fav-btn
          aria-label="Toggle favorite"
          title="Save to Favorites"
          class="flex h-7 w-7 items-center justify-center rounded-md border backdrop-blur-md transition ${
            faved
              ? 'border-rose-400/60 bg-rose-500/30 text-rose-300'
              : 'border-white/15 bg-black/65 text-zinc-200 hover:border-rose-400/50 hover:text-rose-300'
          }"
        >
          <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="${faved ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2">
            <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>
          </svg>
        </button>
      </div>
    </div>
    ${
      faved
        ? '<span data-fav-dot class="pointer-events-none absolute top-2 right-2 z-[2] h-2 w-2 rounded-full bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.9)] group-hover:opacity-0 transition-opacity"></span>'
        : ''
    }
    <div class="pointer-events-none absolute inset-x-0 bottom-0 z-[2] flex items-center justify-between bg-gradient-to-t from-black/85 via-black/45 to-transparent px-2.5 pt-6 pb-1.5 text-[11px] font-mono text-zinc-200 opacity-90 transition-opacity duration-150 group-hover:opacity-100">
      <span class="font-medium tracking-tight drop-shadow">${escapeHtml(resText)}</span>
      <span class="text-[10px] text-zinc-300/90">${escapeHtml(wp.ratioLabel)}</span>
    </div>
  `;

  const img = article.querySelector('img');
  const shimmer = article.querySelector('[data-shimmer]');
  if (img) {
    const reveal = () => {
      img.classList.remove('opacity-0');
      shimmer?.remove();
    };
    if (img.complete && img.naturalWidth > 0) {
      reveal();
    } else {
      img.addEventListener('load', reveal, { once: true });
      img.addEventListener(
        'error',
        () => {
          if (img.dataset.retried !== '1' && wp.previewUrl && img.src !== wp.previewUrl) {
            img.dataset.retried = '1';
            img.src = wp.previewUrl;
            return;
          }
          article.remove();
        },
      );
    }
  }

  const favBtn = article.querySelector('[data-fav-btn]');
  favBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    options?.onToggleFav?.(wp);
  });

  const removeBtn = article.querySelector('[data-remove-btn]');
  removeBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    options?.onRemove?.(wp);
  });

  article.addEventListener('click', () => {
    options?.onOpen?.(wp);
  });

  return article;
}

export function syncCardFavoriteState(root: ParentNode = document): void {
  const cards = root.querySelectorAll<HTMLElement>('.wall-card[data-uid]');
  cards.forEach((card) => {
    const uid = card.dataset.uid;
    if (!uid) return;
    const faved = isFavorited(uid);
    const btn = card.querySelector<HTMLButtonElement>('[data-fav-btn]');
    if (btn) {
      btn.className = `flex h-7 w-7 items-center justify-center rounded-md border backdrop-blur-md transition ${
        faved
          ? 'border-rose-400/60 bg-rose-500/30 text-rose-300'
          : 'border-white/15 bg-black/65 text-zinc-200 hover:border-rose-400/50 hover:text-rose-300'
      }`;
      const svg = btn.querySelector('svg');
      if (svg) svg.setAttribute('fill', faved ? 'currentColor' : 'none');
    }
    const existingDot = card.querySelector('[data-fav-dot]');
    if (faved && !existingDot) {
      const dot = document.createElement('span');
      dot.dataset.favDot = '';
      dot.className =
        'pointer-events-none absolute top-2 right-2 z-[2] h-2 w-2 rounded-full bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.9)] group-hover:opacity-0 transition-opacity';
      card.appendChild(dot);
    } else if (!faved && existingDot) {
      existingDot.remove();
    }
  });
}
