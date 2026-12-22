# WallAstro

A Wallhaven.cc-inspired 4K wallpaper browser built with **Astro 5 SSR**, **Tailwind CSS v4**, and **Node.js**.

## Wallpaper Sources

- **Wallhaven** — Curated HD, 4K & ultrawide wallpapers via the public Wallhaven API v1 (optional `WALLHAVEN_API_KEY` in `.env` for higher rate limits). *Unofficial client; not affiliated with or endorsed by Wallhaven.*
- **Pixabay** — Free high-res photos, illustrations & digital art via the official Pixabay API (set `PIXABAY_API_KEY` in `.env`).

## Features

- **Dynamic Full-Width Layout & Gapless Fluid Grid**: Edge-to-edge full-width layout (`Full` / `Wide` / `Boxed`), CSS `auto-fill` grid, live **Tile Size slider** (`170px`–`440px`), and **Gap toggle** (`Tight` / `None` / `Normal`) with continuous infinite scroll.
- **Fast Lightweight Thumbnails**: Uses native provider thumbnails and a cached `sharp` WebP thumbnail endpoint (`/api/thumb`) with automatic border trimming on the listing grid, while keeping full 4K originals for the lightbox and downloads.
- **Wallhaven-Style Filtering & Purity Slider**: Search (`/` shortcut), sort (`Latest`, `Toplist` + time range, `Random` + shuffle, `Most Viewed`), min resolution, aspect ratio, 29-swatch color picker, and a **25%–100% SFW Purity slider** (defaults to `100% Max` SFW).
- **Rich Detail Lightbox & Shareable Pages**: Keyboard-navigable lightbox (`←`/`→`, `F` favorite, `D` download, `Esc` close, 100% zoom), color palette swatches, clickable tags, one-click SSRF-safe `/api/download` proxy, and standalone `/wallpaper/[source]/[id]` pages.
- **Local Favorites & Collections**: Saved privately in `localStorage` with custom collections and JSON export/import at `/collections`.

## Getting Started

```bash
npm install
npm run dev
```

Open `http://localhost:4321` in your browser.

### Optional Wallhaven API Key

Create a `.env` file if you want higher Wallhaven API limits:

```env
WALLHAVEN_API_KEY=your_key_here
```

## Production Build

```bash
npm run build
npm start
```
