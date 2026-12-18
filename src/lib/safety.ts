import type { PurityLevel, Wallpaper } from './types';

/**
 * Permanent NSFW / explicit blocklist enforced at ALL purity levels (25% through 100%).
 * NSFW is never permitted under any setting.
 */
const ALWAYS_BLOCKED_NSFW_RE =
  /\b(nsfw|nude|nudity|naked|topless|bottomless|lingerie|bikini|swimsuit|swimwear|underwear|panties|bra|cleavage|boobs|breasts|nipple|nipples|erotic|erotica|ecchi|hentai|lewd|lewds|boudoir|pinup|pin-up|sexy|sensual|seductive|provocative|fetish|bdsm|bondage|playboy|onlyfans|oppai|ahegao|yuri|yaoi|gravure|buttocks|garter|undressed|stripper|porn|xxx|r18|18\+|explicit|risque|risqué|nudes|centerfold|fanservice|fan\s*service|sweaty\s*chest)\b/i;

/**
 * Additional suggestive / glamour / anime-character filter enforced at 75% (Strict) and 100% (Ultra).
 */
const STRICT_BLOCKED_RE =
  /\b(glamour|waifu|cosplay|stockings|corset|sheer|see-through|thighs|suggestive|cheesecake|bare\s*skin|anime\s*girl|anime\s*girls|anime\s*woman|bikini\s*model)\b/i;

/**
 * Extra portrait / human / character filter enforced at 100% (Ultra Strict — scenery, nature, architecture, abstract & sci-fi only).
 */
const ULTRA_SCENERY_BLOCKED_RE =
  /\b(woman|women|girl|girls|lady|female|portrait|model|actress|singer|celebrity|fashion|makeup|selfie|anime|manga|chibi|waifu|cosplay|bikini|people)\b/i;

const ALWAYS_BLOCKED_CATEGORIES_RE = /\b(nude|nudity|erotic|glamour|swimwear|lingerie|fetish)\b/i;
const STRICT_BLOCKED_CATEGORIES_RE = /\b(people|anime)\b/i;

export function isStrictlySafeWallpaper(wp: Wallpaper, purity: PurityLevel = 100): boolean {
  // 0% disables content filtering (unfiltered / NSFW allowed)
  if (purity === 0) return true;

  const haystack = [wp.title, wp.sourceUrl, wp.fullUrl, ...(wp.tags || [])]
    .filter(Boolean)
    .join(' ');

  // 1. Always block NSFW & explicit content regardless of slider level
  if (wp.category && ALWAYS_BLOCKED_CATEGORIES_RE.test(wp.category)) {
    return false;
  }
  if (ALWAYS_BLOCKED_NSFW_RE.test(haystack)) {
    return false;
  }

  // 2. At 75%+, exclude People/Anime categories and suggestive terms
  if (purity >= 75) {
    if (wp.category && STRICT_BLOCKED_CATEGORIES_RE.test(wp.category)) {
      return false;
    }
    if (STRICT_BLOCKED_RE.test(haystack)) {
      return false;
    }
  }

  // 3. At 100% (Ultra Strict), keep feed focused on scenery/nature/abstract/sci-fi/architecture
  if (purity >= 100) {
    if (ULTRA_SCENERY_BLOCKED_RE.test(haystack)) {
      return false;
    }
  }

  return true;
}

export function isSafeSearchQuery(q?: string, purity: PurityLevel = 100): boolean {
  if (!q || purity === 0) return true;
  return !ALWAYS_BLOCKED_NSFW_RE.test(q);
}
