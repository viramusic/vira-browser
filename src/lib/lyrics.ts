import type { Track } from "@/types";
import { apiFetch } from "@/lib/viraApi";

export interface LyricLine {
    time: number; // seconds
    text: string;
}

export interface LyricsResult {
    plainLyrics: string | null;
    syncedLyrics: LyricLine[] | null;
    source: "lrclib" | "lrc.red" | "lyrics.ovh";
    instrumental?: boolean;
    color?: string | null;
}

// One lookup per song, shared by the lyrics view and the lookup that runs once a song starts.
// The API also caches lyrics across users; this just dedupes requests from the same app session.
const cache = new Map<string, Promise<LyricsResult | null>>();

export function fetchLyrics(track: Track): Promise<LyricsResult | null> {
    const key = `${track.id}|${track.title}|${track.artist}`;
    let p = cache.get(key);
    if (!p) {
        const params = new URLSearchParams({
            title: track.title,
            artist: track.artist,
            duration: String(Math.round(track.duration || 0)),
        });
        if (track.album) params.set("album", track.album);
        if (track.isrc) params.set("isrc", track.isrc);
        p = apiFetch<{ lyrics: LyricsResult | null }>(
            `/api/v1/lyrics?${params.toString()}`,
        )
            .then((json) => json.lyrics ?? null)
            .catch((err) => {
                cache.delete(key);
                throw err;
            });
        cache.set(key, p);
        p.then(
            (r) => {
                if (!r) cache.delete(key);
            },
            () => cache.delete(key),
        );
        if (cache.size > 200) cache.delete(cache.keys().next().value!);
    }
    return p;
}
