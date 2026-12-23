import { useSyncExternalStore } from "react";
import type { LayoutId } from "@/types";
import { comboOf } from "@/lib/shortcuts";

/**
 * A custom layout: the person's own CSS on top of Classic, Float or Studio. The parts of the app they
 * can style carry `vira-…` class names, listed on vira.wtf/docs. Renaming one breaks people's layouts.
 */
export interface CustomLayout {
  on: boolean;
  /** Its first comment can say `layout: float`, so a shared layout brings the right base with it. */
  css: string;
  /** A picture for `var(--picture)`, as a data address. */
  picture: string | null;
}

export const DOCS_URL = "https://vira.wtf/docs";
/** Always turns a custom layout off, for one that hides the buttons to do it. */
export const OFF_KEYS = "Ctrl + Shift + L";

const KEY = "vira.customLayout.v1";
const MAX_LENGTH = 60_000;
const BASE = /^(\s*\/\*[^*]*?\blayout:\s*)(classic|float|studio)\b/i;

export const baseOf = (css: string): LayoutId => (BASE.exec(css)?.[2].toLowerCase() as LayoutId | undefined) ?? "classic";
export const withBase = (css: string, base: LayoutId) => (BASE.test(css) ? css.replace(BASE, `$1${base}`) : `/* layout: ${base} */\n${css}`);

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

let state: CustomLayout = (() => {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "{}") as Partial<CustomLayout>;
    return { on: saved.on === true, css: typeof saved.css === "string" ? saved.css : "", picture: typeof saved.picture === "string" ? saved.picture : null };
  } catch {
    return { on: false, css: "", picture: null };
  }
})();
const listeners = new Set<() => void>();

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
    name: "Top player",
    css: `/* Top player, layout: classic */

/* The page goes last, so the player sits above it */
.vira-page { order: 1; margin-bottom: 8px; }

/* The queue opens downwards */
.vira-queue { top: 84px; bottom: auto; }
`,
  },
  {
    name: "Vinyl",
    css: `/* Vinyl, layout: float */

/* The cover is a spinning record */
.vira-cover {
  width: 76px;
  height: 76px;
  margin: -22px 0 -4px;
  border-radius: 50%;
  border: 3px solid var(--bg-elevated-2);
  animation: spin-record 8s linear infinite;
}
@keyframes spin-record {
  to { transform: rotate(360deg); }
}

/* Round covers everywhere else */
.vira-card-cover, .vira-song-cover { border-radius: 50%; }
.vira-player-box { border-radius: 999px; padding: 0 28px 0 18px; }
`,
  },
  {
    name: "Sunset",
    css: `/* Sunset, layout: classic */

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
