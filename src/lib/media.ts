import { invoke } from "@tauri-apps/api/core";
import type { Track } from "@/types";
import { isTauri } from "@/lib/utils";
import { searchJamendoTracks } from "@/lib/viraApi";
import { youtubeId } from "@/lib/share";

// The player engine runs on this PC, because YouTube refuses the hosted API. See src-tauri/media.py.
let address: Promise<string> | null = null;
const engine = () =>
  (address ??= invoke<string>("media_server").catch((err) => {
    address = null;
    throw err;
  }));

/** The app has its own engine. A browser preview doesn't, and uses the API. */
export const hasEngine = isTauri;

/** Start it early, so the first song doesn't wait for it. */
export const startEngine = () => {
  if (hasEngine()) void engine().catch((err) => console.warn("[Vira] Player engine:", err));
};

/** Looks the video up, so it plays right away afterwards. Throws if it can't be played. */
export async function prepare(id: string, { video = false, fresh = false } = {}): Promise<string> {
  const ask = async () => {
    const base = await engine();
    const res = await fetch(`${base}/ready/${id}?${video ? "video=1&" : ""}${fresh ? "fresh=1" : ""}`);
    if (!res.ok) throw new Error((await res.text()) || "This can't be played");
    return base;
  };
  try {
    return await ask();
  } catch (err) {
    if (!(err instanceof TypeError)) throw err; // it answered
    address = null; // it stopped; this starts it again
    return ask();
  }
}

const matches = new Map<string, string>();

/** Songs from Spotify playlists and the like have no YouTube id yet, so find the closest match. */
async function findId(track: Track): Promise<string | null> {
  const known = youtubeId(track) ?? matches.get(track.id);
  if (known) return known;
  const results = (await searchJamendoTracks(`${track.artist} ${track.title}`, 10)).filter((t) => youtubeId(t));
  const close = track.duration ? results.find((t) => Math.abs(t.duration - track.duration) <= 8) : undefined;
  const id = youtubeId(close ?? results[0] ?? track);
  if (id) matches.set(track.id, id);
  return id;
}

export async function songUrl(track: Track, fresh: boolean): Promise<string | undefined> {
  const id = await findId(track);
  if (!id) return undefined;
  const base = await prepare(id, { fresh });
  // A new address after a failure, so the player loads it again.
  return `${base}/audio/${id}${fresh ? `?again=${Date.now()}` : ""}`;
}
