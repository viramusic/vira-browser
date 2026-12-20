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

async function fetchJson<T>(url: string, headers?: Record<string, string>): Promise<T> {
  const res = await fetch(url, {
    headers: {
      "X-Client-ID": "Vira/0.2.0 (https://vira.wtf; support@vira.wtf)",
      ...(headers || {}),
    },
  });
  if (!res.ok) {
    throw new Error(`Lyrics request failed: ${res.status}`);
  }
  return (await res.json()) as T;
}

async function fetchText(url: string, headers?: Record<string, string>): Promise<string> {
  const res = await fetch(url, { headers: { "X-Client-ID": "Vira/0.2.0 (https://vira.wtf; support@vira.wtf)", ...(headers || {}) } });
  if (!res.ok) throw new Error(`Lyrics request failed: ${res.status}`);
  return await res.text();
}

async function fetchLrcRed(track: Track): Promise<LyricsResult | null> {
  try {
    const q = `${track.title} ${track.artist}`.trim();
    const search = await fetchJson<any>(`https://lrc.red/search.json?q=${encodeURIComponent(q)}`);
    const hits = Array.isArray(search?.hits) ? search.hits : [];
    if (hits.length === 0) return null;

    const target = Math.round(track.duration || 0);
    const scored = hits
      .map((h: any) => {
        const dur = Number(h.duration) || 0;
        const durScore = target > 0 && dur > 0 ? Math.abs(dur - target) : 999;
        const titleScore = String(h.title || "").toLowerCase().includes(track.title.toLowerCase()) ? 0 : 1;
        return { h, score: titleScore * 10000 + durScore };
      })
      .sort((a: any, b: any) => a.score - b.score);
    const best = scored[0]?.h;
    const isrc = best?.isrc;
    if (!isrc) return null;

    // Prefer LRC (easy to parse). TTML is available too.
    const lrcText = await fetchText(`https://lrc.red/s/${encodeURIComponent(isrc)}.lrc`);
    const synced = parseLrc(lrcText);
    if (synced.length === 0) return null;
    return {
      plainLyrics: null,
      syncedLyrics: synced,
      instrumental: false,
      source: "lrc.red",
      color: best?.color ?? null,
    };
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
