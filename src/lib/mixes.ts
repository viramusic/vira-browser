import type { Track } from "@/types";
import { getSimilarTracks, searchJamendoTracks } from "@/lib/viraApi";
import { songKey } from "@/lib/similar";

/** One of the person's most-played artists, with the songs of theirs they play most. */
export type MixSeed = { artist: string; cover: string; plays: number; tracks: Track[] };

export type Mix = { id: string; name: string; artist: string; cover: string; tracks: Track[]; builtAt: number };

const MIX_SIZE = 30;
const KEEP_MS = 24 * 3600_000; // a mix stays the same for a day, then is made fresh

const local = /^local[_-]/;
const tooLong = (t: Track) => t.duration > 15 * 60;
/** Fan re-uploads and video rips: "[HD-CDQ]", "(Official Music Video)", "Lyrics", and the like. */
const junk = /official (music )?video|music video|lyric video|\blyrics\b|\[hd|\bcdq\b|\b(slowed|sped up|nightcore|8d audio)\b/i;

/** "DJ Khaled - I'm On One" by DJ Khaled is just "I'm On One". */
function tidy(t: Track): Track {
  const prefix = `${t.artist} - `;
  return t.title.toLowerCase().startsWith(prefix.toLowerCase()) ? { ...t, title: t.title.slice(prefix.length) } : t;
}

/**
 * A mix for one artist: the person's favourite songs by them, more of that artist's songs,
 * and songs like them from similar artists, taken in turn so the mix keeps moving.
 */
export async function buildMix(seed: MixSeed): Promise<Mix> {
  const favourites = seed.tracks.filter((t) => !local.test(t.id));
  const [similarLists, more] = await Promise.all([
    Promise.all(favourites.slice(0, 3).map((t) => getSimilarTracks(t).catch(() => [] as Track[]))),
    searchJamendoTracks(seed.artist, 20).catch(() => [] as Track[]),
  ]);
  const sameArtist = (t: Track) => t.artist.toLowerCase().includes(seed.artist.toLowerCase());
  const similarAll = similarLists.flat();
  const lanes = [
    favourites,
    more.filter(sameArtist),
    similarAll.filter((t) => !sameArtist(t)),
    similarAll.filter(sameArtist),
  ];

  const seen = new Set<string>();
  const out: Track[] = [];
  const take = (t: Track | undefined) => {
    if (!t || tooLong(t) || junk.test(t.title)) return;
    t = tidy(t);
    const k = songKey(t.title, t.artist);
    if (seen.has(k)) return;
    seen.add(k);
    out.push({ ...t, queueSource: undefined });
  };
  // Pattern per round: a favourite, a similar artist, another song by them, a similar artist.
  const pattern = [0, 2, 1, 2, 3];
  const pos = [0, 0, 0, 0];
  for (let guard = 0; out.length < MIX_SIZE && guard < 400; guard++) {
    const lane = pattern[guard % pattern.length];
    if (lanes.every((l, i) => pos[i] >= l.length)) break;
    take(lanes[lane][pos[lane]++]);
  }
  return {
    id: `mix:${seed.artist.toLowerCase()}`,
    name: `${seed.artist} Mix`,
    artist: seed.artist,
    cover: seed.cover || out.find((t) => t.cover)?.cover || "",
    tracks: out,
    builtAt: Date.now(),
  };
}

const cacheKey = (userId: string | null) => `vira.mixes.v1.${userId ?? "guest"}`;

/** Mixes made in the last day, so Home doesn't rebuild them every visit. */
export function cachedMixes(userId: string | null): Mix[] {
  try {
    const list = JSON.parse(localStorage.getItem(cacheKey(userId)) || "[]") as Mix[];
    return Array.isArray(list) ? list.filter((m) => Date.now() - m.builtAt < KEEP_MS && m.tracks?.length) : [];
  } catch {
    return [];
  }
}

export function saveMixes(userId: string | null, mixes: Mix[]) {
  try {
    localStorage.setItem(cacheKey(userId), JSON.stringify(mixes));
  } catch {
    /* full storage: they're just made again */
  }
}

/** Fresh mixes for these artists, reusing any made today. */
export async function loadMixes(userId: string | null, seeds: MixSeed[]): Promise<Mix[]> {
  const cached = cachedMixes(userId);
  const mixes = await Promise.all(
    seeds.map((s) => cached.find((m) => m.artist === s.artist) ?? buildMix(s).catch(() => null)),
  );
  const ready = mixes.filter((m): m is Mix => !!m && m.tracks.length >= 5);
  saveMixes(userId, ready);
  return ready;
}
