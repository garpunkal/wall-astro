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
  pixabay: {
    label: 'Pixabay',
    short: 'PX',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30',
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
        <a
          href="${escapeHtml(buildDownloadUrl(wp))}"
          download
          data-download-btn
          aria-label="Download full-res wallpaper"
          title="Download full-res"
          class="flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-black/65 text-zinc-200 backdrop-blur-md transition hover:border-cyan-400/50 hover:text-cyan-200"
        >
          <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
            <polyline points="7 10 12 15 17 10"/>
            <line x1="12" x2="12" y1="15" y2="3"/>
          </svg>
        </a>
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

  const dlBtn = article.querySelector('[data-download-btn]');
  dlBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
  });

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

  attachCardContextMenu(article, wp);

  article.addEventListener('click', () => {
    options?.onOpen?.(wp);
  });

  return article;
}

let contextMenuEl: HTMLDivElement | null = null;
let contextMenuBound = false;

function hideCardContextMenu(): void {
  contextMenuEl?.classList.add('hidden');
}

function ensureContextMenu(): HTMLDivElement {
  if (contextMenuEl) return contextMenuEl;
  const el = document.createElement('div');
  el.id = 'wall-context-menu';
  el.role = 'menu';
  el.className =
    'fixed z-[120] hidden min-w-[210px] overflow-hidden rounded-xl border border-white/12 bg-surface-900/95 p-1.5 text-xs text-zinc-200 shadow-2xl backdrop-blur-md';
  document.body.appendChild(el);
  contextMenuEl = el;

  if (!contextMenuBound) {
    contextMenuBound = true;
    document.addEventListener('click', (e) => {
      if (contextMenuEl && !contextMenuEl.contains(e.target as Node)) {
        hideCardContextMenu();
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') hideCardContextMenu();
    });
    window.addEventListener('scroll', hideCardContextMenu, { passive: true });
    window.addEventListener('resize', hideCardContextMenu, { passive: true });
  }

  return el;
}

export function attachCardContextMenu(card: HTMLElement, wp: Wallpaper): void {
  card.addEventListener('contextmenu', (e) => {
    if (e.shiftKey) return;
    e.preventDefault();
    const menu = ensureContextMenu();
    const dlUrl = buildDownloadUrl(wp);
    const fullUrl = wp.fullUrl || wp.previewUrl || wp.thumbUrl;
    const detailUrl = `/wallpaper/${wp.source}/${encodeURIComponent(wp.id)}`;
    const resLabel = wp.width && wp.height ? `${wp.width}×${wp.height}` : '';

    menu.innerHTML = `
      <a
        href="${escapeHtml(dlUrl)}"
        download
        role="menuitem"
        data-ctx-action
        class="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 font-medium text-cyan-200 transition hover:bg-cyan-500/15"
      >
        <span class="flex items-center gap-2">
          <svg class="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
            <polyline points="7 10 12 15 17 10"/>
            <line x1="12" x2="12" y1="15" y2="3"/>
          </svg>
          Save Full-Res Image
        </span>
        ${resLabel ? `<span class="font-mono text-[10px] text-cyan-300/75">${escapeHtml(resLabel)}</span>` : ''}
      </a>
      <a
        href="${escapeHtml(fullUrl)}"
        target="_blank"
        rel="noopener noreferrer"
        role="menuitem"
        data-ctx-action
        class="flex items-center gap-2 rounded-lg px-2.5 py-2 text-zinc-200 transition hover:bg-white/8"
      >
        <svg class="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
          <polyline points="15 3 21 3 21 9"/>
          <line x1="10" x2="21" y1="14" y2="3"/>
        </svg>
        Open Full Image
      </a>
      <button
        type="button"
        role="menuitem"
        data-ctx-copy
        class="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-zinc-200 transition hover:bg-white/8"
      >
        <svg class="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <rect width="14" height="14" x="8" y="8" rx="2" ry="2"/>
          <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>
        </svg>
        Copy Full-Res Link
      </button>
      <a
        href="${escapeHtml(detailUrl)}"
        role="menuitem"
        data-ctx-action
        class="flex items-center gap-2 rounded-lg px-2.5 py-2 text-zinc-200 transition hover:bg-white/8"
      >
        <svg class="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="12" cy="12" r="10"/>
          <path d="M12 16v-4M12 8h.01"/>
        </svg>
        View Details
      </a>
      <div class="mt-1 border-t border-white/8 px-2.5 pt-1.5 pb-0.5 text-[10px] text-zinc-500">
        Shift + right-click for browser menu
      </div>
    `;

    menu.querySelectorAll('[data-ctx-action]').forEach((item) => {
      item.addEventListener('click', () => hideCardContextMenu());
    });
    menu.querySelector('[data-ctx-copy]')?.addEventListener('click', async () => {
      hideCardContextMenu();
      try {
        await navigator.clipboard.writeText(fullUrl);
        showToast('Full-res image link copied', 'success');
      } catch {
        showToast('Could not copy link', 'error');
      }
    });

    menu.classList.remove('hidden');
    const pad = 8;
    const rect = menu.getBoundingClientRect();
    const x = Math.min(e.clientX, window.innerWidth - rect.width - pad);
    const y = Math.min(e.clientY, window.innerHeight - rect.height - pad);
    menu.style.left = `${Math.max(pad, x)}px`;
    menu.style.top = `${Math.max(pad, y)}px`;
  });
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
