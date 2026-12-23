# Vira Web

Web version of the Vira app (same React UI), meant for hosting (e.g. `open.vira.wtf`).

## Setup

```bash
npm install
cp .env.example .env
```

By default the browser talks to this site's own `/api` path, which is proxied to the API (Vite dev server, `vercel.json`, and `public/_redirects`). Set `VITE_VIRA_API_BASE` only to call an API directly instead.

## Dev

```bash
npm run dev
```

## Build

```bash
npm run build
```

Deploy the `dist/` folder to a static host. SPA redirects are included (`public/_redirects` and `vercel.json`).
"# vira-browser" 
