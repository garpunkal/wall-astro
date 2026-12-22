# WallAstro

A Wallhaven.cc-inspired 4K wallpaper browser built with **Astro 5 SSR**, **Tailwind CSS v4**, and **Node.js**.

## Wallpaper Sources

- **[Wallhaven](https://wallhaven.cc)** — Curated HD, 4K & ultrawide wallpapers via the public Wallhaven API v1 (optional `WALLHAVEN_API_KEY` for higher rate limits). *Unofficial client; not affiliated with or endorsed by Wallhaven.*
- **[Pixabay](https://pixabay.com)** — Free high-res photos, illustrations & digital art via the official Pixabay API (requires `PIXABAY_API_KEY`; automatically skipped if not set).

## Features

- **Dynamic Full-Width Layout & Fluid Grid**: Edge-to-edge layout (`Full` / `Wide` / `Boxed`), CSS `auto-fill` grid, live **Tile Size slider** (`170px`–`440px`), and **Gap toggle** (`Tight` / `None` / `Normal`) with infinite scroll.
- **Fast Lightweight Thumbnails**: Uses native provider thumbnails and a cached `sharp` WebP thumbnail endpoint (`/api/thumb`) with automatic border trimming, while keeping full originals for the lightbox and downloads.
- **SFW Filtering & Purity Slider**: Search (`/` shortcut), sort (`Latest`, `Toplist` + time range, `Random` + shuffle, `Most Viewed`), min resolution, aspect ratio, 29-swatch color picker, and a **25%–100% SFW Purity slider** (defaults to `100% Max` SFW; NSFW is disabled across all levels).
- **Detail Lightbox, Attribution & Shareable Pages**: Keyboard-navigable lightbox (`←`/`→`, `F` favorite, `D` download, `Esc` close, 100% zoom), color palette swatches, clickable tags, creator and source credit links, SSRF-safe `/api/download` proxy, and standalone `/wallpaper/[source]/[id]` pages.
- **Local Favorites & Collections**: Saved privately in `localStorage` with custom collections and JSON export/import at `/collections`.

## Getting Started

```bash
npm install
npm run dev
```

Open `http://localhost:4321` in your browser.

### Environment Variables

Create a local `.env` file (git-ignored):

```env
# Optional — increases Wallhaven API rate limits
WALLHAVEN_API_KEY=your_wallhaven_key

# Required to enable Pixabay results (get one at https://pixabay.com/api/docs/)
PIXABAY_API_KEY=your_pixabay_key
```

All API keys are read strictly server-side and are never exposed to the browser bundle.

## Testing & Verification

```bash
npm run check     # Astro & TypeScript diagnostics
npm run build     # Production SSR build
npm run test:e2e  # Playwright E2E tests against the built server
```

If running Playwright for the first time locally:

```bash
npx playwright install chromium
```

## Deployment & CI (Render + GitHub Actions)

- **Render Blueprint:** [`render.yaml`](./render.yaml) configures a Node.js Web Service (`wall-astro`, Node `22`, `HOST=0.0.0.0`, health check at `/api/sources`, `autoDeploy: false`). Set `WALLHAVEN_API_KEY` (optional) and `PIXABAY_API_KEY` in the Render dashboard under **Environment**.
- **GitHub Actions:** [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) runs on pushes and PRs to `main`:
  1. **Gitleaks** secret scan (full git history, configured via [`.gitleaks.toml`](./.gitleaks.toml))
  2. **Typecheck & Build** (`npm ci`, `npm run check`, `npm run build`)
  3. **Playwright E2E tests** (`npm run test:e2e`, uploading the HTML report on failure)
  4. **Deploy to Render** via the `RENDER_DEPLOY_HOOK_URL` GitHub Actions secret (on `main` only)

## Credits & Attribution

All wallpapers remain the property of their respective creators and platforms. WallAstro displays creator and source credit links in the footer, lightbox modal, and standalone wallpaper detail pages.

- Wallpapers powered by **[Wallhaven](https://wallhaven.cc)** API v1 (unofficial client) and **[Pixabay](https://pixabay.com)** API.

## License

This project's source code is licensed under the [MIT License](./LICENSE) — Copyright (c) 2026 garpunkal.

