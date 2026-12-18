# WallAstro

A Wallhaven.cc-inspired, multi-source 4K wallpaper browser built with **Astro 5 SSR**, **Tailwind CSS v4**, and **Node.js**.

## Wallpaper Sources

- **Wallhaven** — Curated HD, 4K & ultrawide wallpapers (optional `WALLHAVEN_API_KEY` in `.env` for NSFW/account access)
- **WallpaperHub** — Curated 4K, 5K & ultrawide minimal, Fluent & landscape wallpapers
- **Wallpapers.com** — 4K desktop & themed wallpapers by keyword
- **Win Spotlight** — Official Microsoft Windows 11 Spotlight 4K UHD (`3840×2160`) photography

## Features

- **Dynamic Full-Width Layout & Gapless Fluid Grid**: Edge-to-edge full-width layout (`Full` / `Wide` / `Boxed`), CSS `auto-fill` grid, live **Tile Size slider** (`170px`–`440px`), and **Gap toggle** (`Tight` / `None` / `Normal`) with continuous infinite scroll.
- **Fast Lightweight Thumbnails**: Uses native provider thumbnails and a cached `sharp` WebP thumbnail endpoint (`/api/thumb`) with automatic border trimming on the listing grid, while keeping full 4K originals for the lightbox and downloads.
- **Wallhaven-Style Filtering & Purity Slider**: Search (`/` shortcut), sort (`Latest`, `Toplist` + time range, `Random` + shuffle, `Most Viewed`), min resolution, aspect ratio, 29-swatch color picker, and a **0%–100% Purity slider** (defaults to `100% Max` SFW).
- **Rich Detail Lightbox & Shareable Pages**: Keyboard-navigable lightbox (`←`/`→`, `F` favorite, `D` download, `Esc` close, 100% zoom), color palette swatches, clickable tags, one-click SSRF-safe `/api/download` proxy, and standalone `/wallpaper/[source]/[id]` pages.
- **Local Favorites & Collections**: Saved privately in `localStorage` with custom collections and JSON export/import at `/collections`.

## Getting Started

```bash
npm install
npm run dev
```

Open `http://localhost:4321` in your browser.

### Optional Wallhaven API Key

Create a `.env` file if you want higher limits or Wallhaven NSFW access at `0%` purity:

```env
WALLHAVEN_API_KEY=your_key_here
```

## Production Build

```bash
npm run build
npm start
```
