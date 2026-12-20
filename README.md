# Vira Web

Web version of the Vira app (same React UI), meant for hosting (e.g. `open.vira.wtf`).

## Setup

```bash
npm install
cp .env.example .env
```

Set `VITE_VIRA_API_BASE` to your API URL (for example `https://api.vira.wtf`).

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
