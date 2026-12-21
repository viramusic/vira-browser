import { useCallback, useEffect, useMemo, useState } from "react";
import type { Track } from "@/types";
import { getSession } from "@/lib/auth";
import { apiFetch } from "@/lib/viraApi";
import { trackCover } from "@/lib/utils";

type Play = { track: Track; count: number; last: number };

const MAX_PLAYS = 300;
const songKey = (t: Track) => `${t.title}__${t.artist}`.toLowerCase();

function load(key: string): Play[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(parsed) ? parsed.filter((p) => p?.track?.id).map((p) => ({ ...p, track: { ...p.track, cover: trackCover(p.track.id, p.track.cover) } })) : [];
  } catch {
    return [];
  }
}

/** Resolved stream links and blob URLs expire, so only keep a source that lasts. */
function storable(t: Track): Track {
  const { queueSource: _q, recommendedFromId: _r, rowId: _row, ...rest } = t;
  if (t.provider || t.sourceUrl || t.source?.startsWith("blob:")) delete rest.source;
  return rest;
}

/** What this account played on this device, topped up with the history saved on the server. */
export function usePlays(userId: string | null) {
  const key = `vira.plays.v1.${userId ?? "guest"}`;
  const [plays, setPlays] = useState<Play[]>(() => load(key));
  const [remote, setRemote] = useState<Track[]>([]);

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(plays));
    } catch {
      /* ignore */
    }
  }, [key, plays]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const session = await getSession().catch(() => null);
      if (!session?.token) return;
      try {
        const json = await apiFetch<{ items?: any[] }>("/api/v1/history?limit=50");
        if (cancelled) return;
        setRemote(
          (json.items || []).map((h: any, i: number) => ({
            id: h.providerId || h.id || `hist_${i}`,
            title: h.title || "Unknown",
            artist: h.artistName || "Unknown Artist",
            album: h.albumTitle || "",
            duration: Math.round(h.duration || 0),
            cover: /^local[_-]/.test(h.providerId || "")
              ? trackCover(h.providerId, h.artwork)
              : h.artwork || `https://picsum.photos/seed/${encodeURIComponent(h.title || String(i))}/400/400`,
            sourceUrl: h.sourceUrl || h.metadata?.sourceUrl || undefined,
            provider: h.provider || undefined,
          })),
        );
      } catch {
        /* server history is optional */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const record = useCallback((track: Track) => {
    setPlays((prev) => {
      const k = songKey(track);
      const old = prev.find((p) => songKey(p.track) === k);
      const next = { track: storable(track), count: (old?.count ?? 0) + 1, last: Date.now() };
      return [next, ...prev.filter((p) => p !== old)].slice(0, MAX_PLAYS);
    });
  }, []);

  const clear = useCallback(async () => {
    setPlays([]);
    setRemote([]);
    await apiFetch("/api/v1/history", { method: "DELETE" });
  }, []);

  const recent = useMemo(() => {
    const seen = new Set<string>();
    return [...plays.map((p) => p.track), ...remote]
      .filter((t) => {
        const k = songKey(t);
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .slice(0, 100);
  }, [plays, remote]);

  const topTracks = useMemo(() => [...plays].sort((a, b) => b.count - a.count || b.last - a.last).slice(0, 5), [plays]);

  const topArtists = useMemo(() => {
    const byArtist = new Map<string, { name: string; cover: string; count: number }>();
    for (const p of plays) {
      const a = byArtist.get(p.track.artist);
      if (a) a.count += p.count;
      else byArtist.set(p.track.artist, { name: p.track.artist, cover: p.track.cover, count: p.count });
    }
    return [...byArtist.values()].sort((a, b) => b.count - a.count).slice(0, 5);
  }, [plays]);

  // The artists played most, each with the songs of theirs played most, for My Mixes.
  // Songs from the server history count once each, so a new device still gets mixes.
  const mixSeeds = useMemo(() => {
    const byArtist = new Map<string, { artist: string; cover: string; plays: number; songs: Map<string, { track: Track; count: number }> }>();
    const add = (track: Track, count: number) => {
      const name = (track.artist || "").split(/,| & | feat\.? | ft\.? | x /i)[0].trim();
      if (!name || /^(unknown artist|local file)$/i.test(name) || /^local[_-]/.test(track.id)) return;
      const k = name.toLowerCase();
      let a = byArtist.get(k);
      if (!a) byArtist.set(k, (a = { artist: name, cover: track.cover, plays: 0, songs: new Map() }));
      a.plays += count;
      const sk = songKey(track);
      const song = a.songs.get(sk);
      if (song) song.count += count;
      else a.songs.set(sk, { track, count });
    };
    plays.forEach((p) => add(p.track, p.count));
    remote.forEach((t) => add(t, 1));
    return [...byArtist.values()]
      .filter((a) => a.plays >= 2)
      .sort((a, b) => b.plays - a.plays)
      .slice(0, 6)
      .map((a) => ({
        artist: a.artist,
        cover: a.cover,
        plays: a.plays,
        tracks: [...a.songs.values()].sort((x, y) => y.count - x.count).slice(0, 8).map((s) => s.track),
      }));
  }, [plays, remote]);

  return { recent, topTracks, topArtists, mixSeeds, record, clear };
}

export type PlaysApi = ReturnType<typeof usePlays>;
