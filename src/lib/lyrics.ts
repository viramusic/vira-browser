import type { Track } from "@/types";

export interface LyricLine {
  time: number; // seconds
  text: string;
}

export interface LyricsResult {
  plainLyrics: string | null;
  syncedLyrics: LyricLine[] | null;
  source: "lrclib" | "lrc.red";
  instrumental?: boolean;
  color?: string | null;
}

function parseLrc(lrc: string): LyricLine[] {
  const lines: LyricLine[] = [];
  // Supports [mm:ss.xx] or [mm:ss.xxx] and multiple tags per line.
  // Also strip enhanced word-timing tags like <00:19.76> (lrc.red format).
  const tagRe = /\[(\d{2}):(\d{2})(?:\.(\d{1,3}))?\]/g;
  const wordTagRe = /<\d{2}:\d{2}(?:\.\d{1,3})?>/g;
  for (const raw of lrc.split(/\r?\n/)) {
    const text = raw.replace(tagRe, "").replace(wordTagRe, "").trim();
    let match: RegExpExecArray | null;
    const times: number[] = [];
    tagRe.lastIndex = 0;
    while ((match = tagRe.exec(raw)) !== null) {
      const min = Number(match[1]);
      const sec = Number(match[2]);
      const fracStr = match[3] ?? "0";
      const frac = Number(fracStr) / (fracStr.length === 3 ? 1000 : 100);
      times.push(min * 60 + sec + frac);
    }
    if (times.length === 0) continue;
    for (const time of times) {
      lines.push({ time, text });
    }
  }
  lines.sort((a, b) => a.time - b.time);
  // Remove empty leading/trailing artifacts but keep intentional blank lines if timed.
  return lines.filter((l, i) => !(l.text === "" && (i === 0 || i === lines.length - 1)));
}

// lrc.red asks every app to say who it is. A browser can't set User-Agent, so this goes in X-Client-ID.
const CLIENT_ID = "Vira (https://vira.wtf; support@vira.wtf)";

async function fetchJson<T>(url: string, headers?: Record<string, string>): Promise<T> {
  const res = await fetch(url, { headers: { "X-Client-ID": CLIENT_ID, ...(headers || {}) } });
  if (!res.ok) throw new Error(`Lyrics request failed: ${res.status}`);
  return (await res.json()) as T;
}

async function fetchText(url: string): Promise<string | null> {
  const res = await fetch(url, { headers: { "X-Client-ID": CLIENT_ID } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Lyrics request failed: ${res.status}`);
  return await res.text();
}

const ISRC = /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/;

/** "Blinding Lights (feat. X) - Remastered" → "blinding lights", for comparing titles from different services. */
const plainTitle = (t: string) =>
  t
    .toLowerCase()
    .replace(/\s*[([].*?[)\]]/g, "")
    .replace(/\s+-\s+.*$/, "")
    .replace(/\bfeat\.?.*$/, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const words = (t: string) => new Set(t.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1));

async function lrcRedByIsrc(isrc: string, color: string | null = null): Promise<LyricsResult | null> {
  const lrc = await fetchText(`https://lrc.red/s/${encodeURIComponent(isrc)}.lrc`);
  const synced = lrc ? parseLrc(lrc) : [];
  return synced.length > 0 ? { plainLyrics: null, syncedLyrics: synced, instrumental: false, source: "lrc.red", color } : null;
}

/** lrc.red: the exact recording by ISRC when we know it, otherwise a search that only accepts the same song. */
async function fetchLrcRed(track: Track): Promise<LyricsResult | null> {
  try {
    if (track.isrc && ISRC.test(track.isrc)) {
      const exact = await lrcRedByIsrc(track.isrc);
      if (exact) return exact;
    }
    const search = await fetchJson<any>(`https://lrc.red/search.json?q=${encodeURIComponent(`${track.title} ${track.artist}`.trim())}`);
    const hits: any[] = Array.isArray(search?.hits) ? search.hits : [];
    const title = plainTitle(track.title);
    const artists = words(track.artist);
    const target = track.duration || 0;
    const best = hits
      .filter((h) => {
        const t = plainTitle(String(h.title || ""));
        const sameTitle = !!title && (t === title || t.startsWith(title) || title.startsWith(t));
        const sameArtist = artists.size === 0 || [...words(String(h.artist || ""))].some((w) => artists.has(w));
        const dur = Number(h.duration) || 0;
        const sameLength = !target || !dur || Math.abs(dur - target) <= 8;
        return sameTitle && sameArtist && sameLength && ISRC.test(String(h.isrc || ""));
      })
      .sort((a, b) => Math.abs((Number(a.duration) || 0) - target) - Math.abs((Number(b.duration) || 0) - target))[0];
    return best ? await lrcRedByIsrc(best.isrc, best.color ?? null) : null;
  } catch {
    return null;
  }
}

async function fetchLrclib(track: Track): Promise<LyricsResult | null> {
  const params = new URLSearchParams({
    track_name: track.title,
    artist_name: track.artist,
    album_name: track.album || "",
    duration: String(Math.round(track.duration || 0)),
  });

  // 1) Exact match endpoint
  try {
    const data = await fetchJson<any>(`https://lrclib.net/api/get?${params.toString()}`);
    if (data && (data.syncedLyrics || data.plainLyrics)) {
      const synced = data.syncedLyrics ? parseLrc(String(data.syncedLyrics)) : null;
      return {
        plainLyrics: data.plainLyrics ?? null,
        syncedLyrics: synced && synced.length > 0 ? synced : null,
        instrumental: Boolean(data.instrumental),
        source: "lrclib",
      };
    }
  } catch {
    // fall through to search
  }

  // 2) Search fallback (useful when duration/album don't match exactly)
  try {
    const search = new URLSearchParams({
      track_name: track.title,
      artist_name: track.artist,
    });
    const results = await fetchJson<any[]>(`https://lrclib.net/api/search?${search.toString()}`);
    if (Array.isArray(results) && results.length > 0) {
      // Pick best: prefer synced lyrics, then closest duration.
      const target = Math.round(track.duration || 0);
      const scored = results
        .map((r) => {
          const dur = Number(r.duration) || 0;
          const durScore = target > 0 && dur > 0 ? Math.abs(dur - target) : 999;
          const hasSynced = r.syncedLyrics ? 0 : 1;
          return { r, score: hasSynced * 10000 + durScore };
        })
        .sort((a, b) => a.score - b.score);
      const best = scored[0]?.r;
      if (best && (best.syncedLyrics || best.plainLyrics)) {
        const synced = best.syncedLyrics ? parseLrc(String(best.syncedLyrics)) : null;
        return {
          plainLyrics: best.plainLyrics ?? null,
          syncedLyrics: synced && synced.length > 0 ? synced : null,
          instrumental: Boolean(best.instrumental),
          source: "lrclib",
        };
      }
    }
  } catch {
    // ignore
  }

  return null;
}

export async function fetchLyrics(track: Track): Promise<LyricsResult | null> {
  // Try lrc.red first (word/syllable-synced sources), then LRCLIB.
  const lrcRed = await fetchLrcRed(track);
  if (lrcRed?.syncedLyrics?.length || lrcRed?.plainLyrics) return lrcRed;
  return await fetchLrclib(track);
}
