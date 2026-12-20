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

/** Where the Vira API lives. Set VITE_VIRA_API_BASE=http://localhost:3000 to use one on this PC. */
export const API_ORIGIN: string = ((import.meta as any).env?.VITE_VIRA_API_BASE || "https://api.vira.wtf").replace(/\/+$/, "");

/** Local files have no cover. Older versions gave them a random photo, which may still be saved; drop it. */
export function trackCover(id: string, cover?: string | null): string {
  if (/^local[_-]/.test(id) && (!cover || cover.includes("picsum.photos"))) return "";
  return cover || "";
}

/** The API gives its own files as paths, and everything else as full addresses. */
export const mediaUrl = (url: string) => (url.startsWith("/") ? API_ORIGIN + url : url);

/** YouTube's 320×180 cover instead of the 1280×720 one, which takes 16 times the memory. */
export const smallCover = (url: string) =>
  url.replace(/^(https:\/\/i\.ytimg\.com\/vi(?:_webp)?\/[\w-]{11}\/)(?:maxres|sd|hq)default\./, "$1mqdefault.");
