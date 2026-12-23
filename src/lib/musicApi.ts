import type { Track } from "@/types";
import { searchJamendoTracks, getJamendoTrending } from "@/lib/viraApi";
import { cleanArtistName } from "@/lib/artists";

type AudiusTrack = {
  id: string;
  title: string;
  duration?: number;
  artwork?: { "150x150"?: string; "480x480"?: string; "1000x1000"?: string } | null;
  user?: { name?: string; handle?: string };
  playlist_name?: string;
  stream?: { url?: string; mirrors?: string[] } | null;
};

let cachedHost: string | null = null;
let hostPromise: Promise<string> | null = null;

async function getAudiusHost(): Promise<string> {
  if (cachedHost) return cachedHost;
  if (hostPromise) return hostPromise;
  hostPromise = (async () => {
    const res = await fetch("https://api.audius.co");
    if (!res.ok) throw new Error("Failed to discover Audius API host");
    const json = (await res.json()) as { data?: string[] };
    const host = json.data?.[0];
    if (!host) throw new Error("No Audius host available");
    cachedHost = host.replace(/\/$/, "");
    return cachedHost;
  })();
  try {
    return await hostPromise;
  } finally {
    // keep cachedHost; allow retry if it failed
    if (!cachedHost) hostPromise = null;
  }
}

function mapAudiusTrack(t: AudiusTrack, host: string): Track {
  const cover =
    t.artwork?.["480x480"] ||
    t.artwork?.["1000x1000"] ||
    t.artwork?.["150x150"] ||
    `https://picsum.photos/seed/audius-${encodeURIComponent(t.id)}/400/400`;
  const artist = cleanArtistName(t.user?.name || t.user?.handle || "Unknown Artist", t.title);
  const streamUrl =
    t.stream?.url ||
    `${host}/v1/tracks/${encodeURIComponent(t.id)}/stream?app_name=Vira`;
  return {
    id: `audius_${t.id}`,
    title: t.title || "Untitled",
    artist,
    album: t.playlist_name || "Audius",
    duration: Math.round(t.duration || 0),
    cover,
    source: streamUrl,
  };
}

export async function searchOnlineTracks(query: string, limit = 20): Promise<Track[]> {
  const q = query.trim();
  if (!q) return [];

  // Prefer the local Vira Music API (Jamendo provider) when available.
  try {
    const jamendo = await searchJamendoTracks(q, limit);
    if (jamendo.length > 0) return jamendo;
  } catch {
    // Fall back to Audius public search.
  }

  const host = await getAudiusHost();
  const url = `${host}/v1/tracks/search?query=${encodeURIComponent(q)}&app_name=Vira&limit=${limit}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Search failed (${res.status})`);
  const json = (await res.json()) as { data?: AudiusTrack[] };
  const items = Array.isArray(json.data) ? json.data : [];
  return items.map((t) => mapAudiusTrack(t, host));
}

export async function getTrendingTracks(limit = 20): Promise<Track[]> {
  // Prefer local Vira Music API (Jamendo provider) when available.
  try {
    const jamendo = await getJamendoTrending(limit);
    if (jamendo.length > 0) return jamendo;
  } catch {
    // Fall back to Audius.
  }

  const host = await getAudiusHost();
  const url = `${host}/v1/tracks/trending?app_name=Vira&limit=${limit}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Trending failed (${res.status})`);
  const json = (await res.json()) as { data?: AudiusTrack[] };
  const items = Array.isArray(json.data) ? json.data : [];
  return items.map((t) => mapAudiusTrack(t, host));
}
