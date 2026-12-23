import { useSyncExternalStore } from "react";
import { comboOf } from "@/lib/shortcuts";

/**
 * A custom layout: the person's own CSS on From scratch, where every button and piece of the player is
 * loose (see FreeShell). Classic, Float and Studio can't be built on. The parts they can style carry
 * `vira-…` class names, listed on vira.wtf/docs. Renaming one breaks people's layouts.
 */
export interface CustomLayout {
  on: boolean;
  css: string;
  /** A picture for `var(--picture)`, as a data address. */
  picture: string | null;
}

export const DOCS_URL = "https://vira.wtf/docs";
/** Always turns a custom layout off, for one that hides the buttons to do it. */
export const OFF_KEYS = "Ctrl + Shift + L";

const KEY = "vira.customLayout.v1";
const MAX_LENGTH = 60_000;
/** 0.4.16 let layouts build on Classic, Float or Studio, and said so in the first comment. */
const OLD_BASE = /^(\s*\/\*[^*]*?),?\s*\blayout:\s*(classic|float|studio)\b/i;

/** Undo CSS escapes, so `\75rl(` can't slip past the check below. */
const unescapeCss = (css: string) =>
  css
    .replace(/\\([0-9a-f]{1,6})(?:\r\n|\s)?/gi, (_, hex: string) => {
      const code = parseInt(hex, 16);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    })
    .replace(/\\(?:\r\n|[\s\S])/g, (m) => (/[\r\n\f]/.test(m) ? "" : m.slice(1)));

/** What's wrong with a layout, in words for the person writing it, or null when it can be used. */
export function problemWith(css: string): string | null {
  if (css.length > MAX_LENGTH) return "This layout is too long. Keep it under 60,000 characters.";
  // Layouts get shared, and one that loads things from a website could track people or read what they type.
  for (const text of [css, unescapeCss(css)]) {
    if (/@import|image-set\s*\(|\bsrc\s*\(/i.test(text) || /url\s*\((?!\s*["']?\s*data:(?:image|font)\/)/i.test(text)) {
      return "Layouts can't load anything from a website. For a background, use Add picture and var(--picture).";
    }
  }
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/"(?:\\[\s\S]|[^"\\\n])*"|'(?:\\[\s\S]|[^'\\\n])*'/g, "");
  if (bare.includes("/*")) return "A comment is missing its closing */.";
  const open = bare.split("{").length - bare.split("}").length;
  if (open > 0) return "A closing } is missing.";
  if (open < 0) return "There's one } too many.";
  return null;
}

const read = (): CustomLayout => {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "{}") as Partial<CustomLayout>;
    const css = typeof saved.css === "string" ? saved.css : "";
    // One of those would look broken now, so it's switched off. The CSS is kept.
    if (OLD_BASE.test(css)) saved.on = false;
    return { on: saved.on === true, css: css.replace(OLD_BASE, "$1"), picture: typeof saved.picture === "string" ? saved.picture : null };
  } catch {
    return { on: false, css: "", picture: null };
  }
};
let state = read();
const listeners = new Set<() => void>();
// The mini player is another window: it follows what the main one saves.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key !== KEY) return;
    state = read();
    listeners.forEach((l) => l());
  });
}

/** Returns false when it couldn't be saved, because the picture doesn't fit in storage. */
export function setCustomLayout(patch: Partial<CustomLayout>): boolean {
  const next = { ...state, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    return false;
  }
  state = next;
  listeners.forEach((l) => l());
  return true;
}

export const useCustomLayout = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );

/** The app sets its colors with longer selectors than `:root`, so a plain `:root` has to count for more. */
function strengthenRoot(rules: CSSRuleList) {
  for (const rule of rules) {
    if (rule instanceof CSSStyleRule && rule.selectorText.includes(":root")) {
      rule.selectorText = rule.selectorText.replace(/:root\b/g, ":root:root:root:root");
    }
    const inner = (rule as CSSGroupingRule).cssRules;
    if (inner) strengthenRoot(inner);
  }
}

let sheet: CSSStyleSheet | null = null;
let version = 0;
/** Put a layout on the page, or take it off with null. */
export function applyCustomLayout(css: string | null, picture: string | null) {
  document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet);
  sheet = null;
  // Drawn parts, such as the wave, watch the page's attributes to know when to pick up new colors.
  queueMicrotask(() => (document.documentElement.dataset.custom = String(++version)));
  if (css === null || problemWith(css)) return;
  const next = new CSSStyleSheet();
  next.replaceSync(css);
  strengthenRoot(next.cssRules);
  next.insertRule(`:root { --picture: ${picture?.startsWith("data:image/") ? `url("${picture}")` : "none"}; }`);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, next];
  sheet = next;
}

export const isOffShortcut = (e: KeyboardEvent) => comboOf(e) === OFF_KEYS;

/** Shrink a picture so it can be kept on this device. */
export async function readPicture(file: File): Promise<string> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 1920 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return canvas.toDataURL("image/jpeg", 0.82);
}

/** Ready-made layouts to start from. They are shown on vira.wtf/docs too, so keep the two the same. */
export const TEMPLATES: Array<{ name: string; css: string }> = [
  {
    name: "From scratch",
    css: `/* From scratch */

/* The app is one grid. Each word is a part: move it, stretch it over
   more squares, or use a dot for an empty square. */
.vira-app {
  grid-template-columns: 200px 72px minmax(0, 1fr) 40px minmax(0, 1fr) repeat(5, 40px) minmax(0, 1fr) repeat(5, 36px) 120px;
  grid-template-rows: 44px repeat(3, 40px) minmax(0, 1fr) 40px 44px 36px;
  grid-template-areas:
    "logo back forward drag drag drag drag drag drag drag drag drag drag drag drag window window"
    "home page page page page page page page page page page page page page page page page"
    "search page page page page page page page page page page page page page page page page"
    "library page page page page page page page page page page page page page page page page"
    "playlists page page page page page page page page page page page page page page page page"
    "settings page page page page page page page page page page page page page page page page"
    "profile cover title like . shuffle previous play next repeat . video together mini lyrics queue volume"
    "profile cover artist like progress progress progress progress progress progress progress video together mini lyrics queue volume";
}

/* Hide a part you don't want, and take its word out of the grid too:
.vira-shuffle { display: none; } */
`,
  },
  {
    name: "Stage",
    css: `/* Stage */

/* A big cover with everything under it, and the page beside it */
.vira-app {
  grid-template-columns: repeat(5, 60px) repeat(4, auto) minmax(0, 1fr) 40px 40px 120px;
  grid-template-rows: 48px 300px 36px 36px 40px 64px 40px 40px minmax(0, 1fr);
  grid-template-areas:
    "logo . . . profile home search library settings drag back forward window"
    "cover cover cover cover cover page page page page page page page page"
    "title title title title like page page page page page page page page"
    "artist artist artist artist video page page page page page page page page"
    "progress progress progress progress progress page page page page page page page page"
    "shuffle previous play next repeat page page page page page page page page"
    "together mini . lyrics queue page page page page page page page page"
    "volume volume volume volume volume page page page page page page page page"
    "playlists playlists playlists playlists playlists page page page page page page page page";
}

.vira-cover { width: 268px; height: 268px; border-radius: 20px; }
.vira-title { padding-left: 16px; font-size: 20px; font-weight: 700; }
.vira-artist { padding-left: 16px; font-size: 14px; }
.vira-progress { padding: 0 12px; }
.vira-play { width: 52px; height: 52px; }
.vira-volume { padding: 0 20px; }

/* Playlists are a row of covers */
.vira-playlists { flex-direction: row; align-self: end; overflow-x: auto; padding: 8px 12px; }
.vira-playlist { padding: 0; }
.vira-playlist-cover { width: 44px; height: 44px; }
.vira-playlist-name, .vira-profile-name { display: none; }
.vira-profile-button { padding: 0; justify-content: center; }
.vira-page { margin-bottom: 8px; }
`,
  },
  {
    name: "Vinyl",
    css: `/* Vinyl */

/* The cover is a spinning record */
.vira-cover {
  width: 70px;
  height: 70px;
  border-radius: 50%;
  border: 3px solid var(--bg-elevated-2);
  animation: spin-record 8s linear infinite;
}
@keyframes spin-record {
  to { transform: rotate(360deg); }
}

/* Round covers everywhere else */
.vira-card-cover, .vira-mix-cover, .vira-song-cover, .vira-playlist-cover { border-radius: 50%; }
`,
  },
  {
    name: "Sunset",
    css: `/* Sunset */

:root {
  --bg-app: #1d1024;
  --bg-panel: rgba(42, 22, 48, 0.72);
  --bg-modal: #2f1a37;
  --bg-surface: #3a2142;
  --bg-elevated: #472a50;
  --bg-elevated-2: #5b3865;
  --hover: rgba(255, 220, 200, 0.1);
  --border-subtle: rgba(255, 220, 200, 0.14);
  --border-strong: rgba(255, 220, 200, 0.3);
  --text-primary: #fff1e8;
  --text-muted: #cfa9b8;
  --accent: #ff9e6d;
  --accent-ink: #2b0f08;
  --accent-strong: #ffb48c;
}

/* Add a picture and it goes behind the whole app */
.vira-app {
  background: var(--picture) center / cover,
    linear-gradient(160deg, #3b1c4a, #1d1024 55%, #6b2d3f);
}
`,
  },
];
