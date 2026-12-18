import type { AspectRatioFilter, MinResolutionFilter } from './types';

export const USER_AGENT = 'WallAstro/0.1 (+https://github.com/garpunkal/wall-astro)';

export const ALLOWED_MEDIA_HOSTS = new Set([
  'w.wallhaven.cc',
  'th.wallhaven.cc',
  'cdn.wallpaperhub.app',
  'wallpaperhub.app',
  'wallpapers.com',
  'www.wallpapers.com',
  'res.public.onecdn.static.microsoft',
]);

export function isAllowedMediaUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (ALLOWED_MEDIA_HOSTS.has(host)) return true;
    return (
      host.endsWith('.wallhaven.cc') ||
      host.endsWith('.wallpaperhub.app') ||
      host.endsWith('.wallpapers.com') ||
      host.endsWith('.static.microsoft') ||
      host.endsWith('.akamaized.net')
    );
  } catch {
    return false;
  }
}

export function getEnv(name: string): string | undefined {
  const metaEnv = (import.meta.env as Record<string, string | undefined> | undefined)?.[name];
  const procEnv = (
    globalThis as { process?: { env?: Record<string, string | undefined> } }
  ).process?.env?.[name];
  const val = (procEnv || metaEnv || '').trim();
  return val.length > 0 ? val : undefined;
}

export function computeRatioLabel(width: number, height: number): string {
  if (!width || !height) return 'Unknown';
  const ratio = width / height;
  const presets: Array<{ label: string; value: number }> = [
    { label: '32:9', value: 32 / 9 },
    { label: '21:9', value: 21 / 9 },
    { label: '16:9', value: 16 / 9 },
    { label: '16:10', value: 16 / 10 },
    { label: '3:2', value: 3 / 2 },
    { label: '4:3', value: 4 / 3 },
    { label: '5:4', value: 5 / 4 },
    { label: '1:1', value: 1 },
    { label: '4:5', value: 4 / 5 },
    { label: '3:4', value: 3 / 4 },
    { label: '2:3', value: 2 / 3 },
    { label: '9:16', value: 9 / 16 },
    { label: '9:19.5', value: 9 / 19.5 },
  ];

  for (const preset of presets) {
    if (Math.abs(ratio - preset.value) / preset.value <= 0.045) {
      return preset.label;
    }
  }
  return `${ratio.toFixed(2)}:1`;
}

export function parseResolutionFilter(minRes?: MinResolutionFilter): { minW: number; minH: number } | null {
  if (!minRes) return null;
  const match = /^(\d+)x(\d+)$/.exec(minRes);
  if (!match) return null;
  return { minW: Number(match[1]), minH: Number(match[2]) };
}

export function matchesResolution(width: number, height: number, minRes?: MinResolutionFilter): boolean {
  const parsed = parseResolutionFilter(minRes);
  if (!parsed) return true;
  if (!width || !height) return true;
  return width >= parsed.minW && height >= parsed.minH;
}

export function matchesAspectRatio(width: number, height: number, ratioFilter?: AspectRatioFilter): boolean {
  if (!ratioFilter || !width || !height) return true;
  const ratio = width / height;
  switch (ratioFilter) {
    case '16x9':
      return ratio >= 1.65 && ratio <= 1.92;
    case '16x10':
      return ratio >= 1.48 && ratio <= 1.68;
    case '21x9':
      return ratio >= 2.15;
    case '9x16':
      return ratio <= 0.72;
    case '1x1':
      return ratio >= 0.9 && ratio <= 1.12;
    default:
      return true;
  }
}

export function formatBytes(bytes?: number): string {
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

export function normalizeHex(color?: string): string | null {
  if (!color) return null;
  const cleaned = color.trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{6}$/.test(cleaned)) {
    return `#${cleaned}`;
  }
  return null;
}

export function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/-+/g, '-').slice(0, 120);
}

export async function fetchJson<T>(url: string, init?: RequestInit, timeoutMs = 9500): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...init,
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json',
        ...(init?.headers || {}),
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${res.statusText}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export const WALLHAVEN_PALETTE = [
  '#660000', '#990000', '#cc0000', '#cc3333', '#ea4c88', '#993399',
  '#663399', '#333399', '#0066cc', '#0099cc', '#66cccc', '#77cc33',
  '#669900', '#336600', '#666600', '#999900', '#cccc33', '#ffff00',
  '#ffcc33', '#ff9900', '#ff6600', '#cc6633', '#996633', '#663300',
  '#000000', '#999999', '#cccccc', '#ffffff', '#424153',
];
