import type { Wallpaper } from '../types';

export interface WallpaperCollection {
  id: string;
  name: string;
  createdAt: string;
  items: Wallpaper[];
}

const STORAGE_KEY = 'wallastro.collections.v1';
export const FAVORITES_ID = 'favorites';
export const COLLECTIONS_EVENT = 'wallastro:collections-changed';

function defaultCollections(): WallpaperCollection[] {
  return [
    {
      id: FAVORITES_ID,
      name: 'Favorites',
      createdAt: new Date().toISOString(),
      items: [],
    },
  ];
}

function readStore(): WallpaperCollection[] {
  if (typeof window === 'undefined') return defaultCollections();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultCollections();
    const parsed = JSON.parse(raw) as WallpaperCollection[];
    if (!Array.isArray(parsed) || parsed.length === 0) return defaultCollections();
    if (!parsed.some((c) => c.id === FAVORITES_ID)) {
      parsed.unshift(defaultCollections()[0]);
    }
    return parsed;
  } catch {
    return defaultCollections();
  }
}

function writeStore(collections: WallpaperCollection[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(collections));
    window.dispatchEvent(new CustomEvent(COLLECTIONS_EVENT));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function getCollections(): WallpaperCollection[] {
  return readStore();
}

export function isFavorited(uid: string): boolean {
  const fav = readStore().find((c) => c.id === FAVORITES_ID);
  return Boolean(fav?.items.some((i) => i.uid === uid));
}

export function isSavedAnywhere(uid: string): boolean {
  return readStore().some((c) => c.items.some((i) => i.uid === uid));
}

export function getCollectionsContaining(uid: string): string[] {
  return readStore()
    .filter((c) => c.items.some((i) => i.uid === uid))
    .map((c) => c.id);
}

export function getAllSavedWallpapers(): Wallpaper[] {
  const seen = new Set<string>();
  const out: Wallpaper[] = [];
  for (const col of readStore()) {
    for (const item of col.items) {
      if (!seen.has(item.uid)) {
        seen.add(item.uid);
        out.push(item);
      }
    }
  }
  return out;
}

export function getTotalSavedCount(): number {
  return getAllSavedWallpapers().length;
}

export function toggleFavorite(wallpaper: Wallpaper): boolean {
  const cols = readStore();
  const fav = cols.find((c) => c.id === FAVORITES_ID)!;
  const idx = fav.items.findIndex((i) => i.uid === wallpaper.uid);
  let added = false;
  if (idx >= 0) {
    fav.items.splice(idx, 1);
    added = false;
  } else {
    fav.items.unshift(wallpaper);
    added = true;
  }
  writeStore(cols);
  return added;
}

export function toggleInCollection(collectionId: string, wallpaper: Wallpaper): boolean {
  const cols = readStore();
  const col = cols.find((c) => c.id === collectionId);
  if (!col) return false;
  const idx = col.items.findIndex((i) => i.uid === wallpaper.uid);
  let added = false;
  if (idx >= 0) {
    col.items.splice(idx, 1);
    added = false;
  } else {
    col.items.unshift(wallpaper);
    added = true;
  }
  writeStore(cols);
  return added;
}

export function removeFromCollection(collectionId: string, uid: string): void {
  const cols = readStore();
  const col = cols.find((c) => c.id === collectionId);
  if (!col) return;
  col.items = col.items.filter((i) => i.uid !== uid);
  writeStore(cols);
}

export function createCollection(name: string): WallpaperCollection | null {
  const trimmed = name.trim().slice(0, 48);
  if (!trimmed) return null;
  const cols = readStore();
  const id = `col-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const created: WallpaperCollection = {
    id,
    name: trimmed,
    createdAt: new Date().toISOString(),
    items: [],
  };
  cols.push(created);
  writeStore(cols);
  return created;
}

export function renameCollection(collectionId: string, newName: string): boolean {
  if (collectionId === FAVORITES_ID) return false;
  const trimmed = newName.trim().slice(0, 48);
  if (!trimmed) return false;
  const cols = readStore();
  const col = cols.find((c) => c.id === collectionId);
  if (!col) return false;
  col.name = trimmed;
  writeStore(cols);
  return true;
}

export function deleteCollection(collectionId: string): boolean {
  if (collectionId === FAVORITES_ID) return false;
  const cols = readStore().filter((c) => c.id !== collectionId);
  writeStore(cols);
  return true;
}

export function exportCollectionsJson(): string {
  return JSON.stringify(
    {
      version: 1,
      exportedAt: new Date().toISOString(),
      collections: readStore(),
    },
    null,
    2,
  );
}

export function importCollectionsJson(raw: string): { importedCount: number; error?: string } {
  try {
    const parsed = JSON.parse(raw) as { collections?: WallpaperCollection[] } | WallpaperCollection[];
    const incoming = Array.isArray(parsed) ? parsed : parsed?.collections;
    if (!Array.isArray(incoming)) {
      return { importedCount: 0, error: 'Invalid backup format.' };
    }
    const current = readStore();
    let importedCount = 0;

    for (const col of incoming) {
      if (!col || typeof col.name !== 'string' || !Array.isArray(col.items)) continue;
      let target = current.find(
        (c) => c.id === col.id || c.name.toLowerCase() === col.name.toLowerCase(),
      );
      if (!target) {
        target = {
          id: col.id === FAVORITES_ID ? FAVORITES_ID : `col-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          name: col.name.slice(0, 48),
          createdAt: col.createdAt || new Date().toISOString(),
          items: [],
        };
        current.push(target);
      }
      const existingUids = new Set(target.items.map((i) => i.uid));
      for (const item of col.items) {
        if (item && item.uid && item.thumbUrl && !existingUids.has(item.uid)) {
          target.items.push(item);
          existingUids.add(item.uid);
          importedCount++;
        }
      }
    }

    writeStore(current);
    return { importedCount };
  } catch {
    return { importedCount: 0, error: 'Could not parse JSON file.' };
  }
}
