import type { Track } from "@/types";
import type { CatalogAlbum } from "@/lib/catalog";
import type { MixSeed } from "@/lib/mixes";
import { mainArtist } from "@/lib/artists";
import { apiFetch, getOnboardingState } from "@/lib/viraApi";

export type SuggestedArtist = { id: number; name: string; image: string; like: string; genre: string };
export type NewRelease = CatalogAlbum & { date: string; genre: string };
export type SuggestedSongs = { like: string; genre: string; tracks: Track[] };
export type Suggestions = {
  /** The artists all of this is based on. */
  from: string[];
  genres: string[];
  artists: SuggestedArtist[];
  releases: NewRelease[];
  songs: SuggestedSongs[];
};

const KEEP_MS = 6 * 3600_000;
const KEY = "vira.discover.v1";

/** The artists someone plays most, or the ones they picked when they joined if they haven't played much yet. */
async function basis(seeds: MixSeed[], signedIn: boolean): Promise<string[]> {
  const played = seeds.map((s) => mainArtist(s.tracks[0]?.artist || s.artist));
  let picked: string[] = [];
  if (played.length < 3 && signedIn) {
    const prefs = await getOnboardingState().then((s) => s.musicPreferences || {}).catch(() => ({}) as any);
    picked = Array.isArray(prefs.artists) ? prefs.artists.filter((a: unknown) => typeof a === "string" && a) : [];
  }
  const seen = new Set<string>();
  return [...played, ...picked].filter((a) => a && !seen.has(a.toLowerCase()) && !!seen.add(a.toLowerCase())).slice(0, 5);
}

const keep = (from: string[]) => from.join("|").toLowerCase();

function kept(from: string[]): Suggestions | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "null");
    return saved?.key === keep(from) && Date.now() - saved.at < KEEP_MS ? saved.data : null;
  } catch {
    return null;
  }
}

const loading = new Map<string, Promise<Suggestions>>();

/** Null when there's nothing to go on yet. Throws when the server can't be reached. */
export async function loadSuggestions(seeds: MixSeed[], signedIn: boolean): Promise<Suggestions | null> {
  const from = await basis(seeds, signedIn);
  if (!from.length) return null;
  const saved = kept(from);
  if (saved) return saved;
  const key = keep(from);
  let job = loading.get(key);
  if (!job) {
    job = apiFetch<Omit<Suggestions, "from">>("/v1/catalog/discover?" + from.map((a) => "artist=" + encodeURIComponent(a)).join("&"))
      .then((found) => {
        const data = { ...found, from };
        try {
          if (found.artists.length) localStorage.setItem(KEY, JSON.stringify({ key, at: Date.now(), data }));
        } catch {
          // Full storage: they're just asked for again.
        }
        return data;
      })
      .finally(() => loading.delete(key));
    loading.set(key, job);
  }
  return job;
}

/** "Today", "3 days ago", "Nov 14". */
export function ago(date: string, now = new Date()): string {
  const day = new Date(date + "T00:00:00");
  const days = Math.floor((now.getTime() - day.getTime()) / 86_400_000);
  if (!Number.isFinite(days)) return "";
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return day.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
