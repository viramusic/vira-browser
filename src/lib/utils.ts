export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export function uid(prefix = "id"): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

const API_HOST = "https://open.vira.wtf";

/**
 * Where the Vira API lives. On the web it's the same origin: the host proxies /api to the
 * backend, so the API's address isn't exposed. The desktop app has no proxy, so it talks to
 * the API directly. Set VITE_VIRA_API_BASE to override either.
 */
export const API_ORIGIN: string = (
  import.meta.env.VITE_VIRA_API_BASE ||
  (isTauri() ? API_HOST : "")
).replace(/\/+$/, "");

/** The WebSocket address for an API path, on the same origin when the API is proxied. */
export function apiSocketUrl(path: string): string {
  if (API_ORIGIN) return `${API_ORIGIN.replace(/^http/, "ws")}${path}`;
  const scheme = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${scheme}//${window.location.host}${path}`;
}

/** Local files have no cover. Older versions gave them a random photo, which may still be saved; drop it. */
export function trackCover(id: string, cover?: string | null): string {
  if (/^local[_-]/.test(id) && (!cover || cover.includes("picsum.photos"))) return "";
  return cover || "";
}

/** The API gives its own files as paths, and everything else as full addresses. */
export function mediaUrl(url: string): string {
  if (url.startsWith("/")) return API_ORIGIN + url;
  // Keep the API's own files on the proxy too, even if the server wrote its full address.
  if (!API_ORIGIN && url.startsWith(API_HOST)) return url.slice(API_HOST.length);
  return url;
}

/** YouTube's 320×180 cover instead of the 1280×720 one, which takes 16 times the memory. */
export const smallCover = (url: string) =>
  url.replace(/^(https:\/\/i\.ytimg\.com\/vi(?:_webp)?\/[\w-]{11}\/)(?:maxres|sd|hq)default\./, "$1mqdefault.");
