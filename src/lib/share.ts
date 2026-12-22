import type { Track } from "@/types";
import { apiFetch, mapSavedPlaylistToUi, mapTrack, type SavedPlaylist } from "@/lib/viraApi";

/** The page that opens the app. Set VITE_VIRA_LINK_BASE to use another one. */
const LINK_BASE = ((import.meta as any).env?.VITE_VIRA_LINK_BASE || "https://link.vira.wtf").replace(/\/+$/, "");

// A track is a YouTube id, or "mc." and a Monochrome id with ":" written as ".".
const IDS = { track: /^(?:[\w-]{11}|mc\.[\w.-]{8,80})$/, playlist: /^[a-z0-9]{20,40}$/, listen: /^[a-z0-9]{16}$/ };
export type SharedLink = { type: "track" | "playlist" | "listen"; id: string };

export const linkFor = ({ type, id }: SharedLink) => `${LINK_BASE}/${type}?id=${encodeURIComponent(id)}`;

/** open.vira.wtf/track?id=… (the web player's own address for a shared link) as a vira:// link, or null. */
export function linkFromAddress(loc: { pathname: string; search: string }): string | null {
  const type = loc.pathname.replace(/\/+$/, "").slice(1);
  if (type !== "track" && type !== "playlist" && type !== "listen") return null;
  const id = new URLSearchParams(loc.search).get("id");
  return id ? `vira://${type}?id=${id}` : null;
}

/** Links can come from anywhere, so accept only the known kinds with a well-formed id. */
export function parseLink(url: string): SharedLink | null {
  const m = url.match(/^vira:\/\/(track|playlist|listen)\/?\?id=([\w.-]+)$/);
  if (!m) return null;
  const type = m[1] as SharedLink["type"];
  return IDS[type].test(m[2]) ? { type, id: m[2] } : null;
}

/** The song's YouTube id, or null if it has none (such as files on this PC). */
export function youtubeId(track: Track): string | null {
  const fromUrl = track.sourceUrl?.match(/(?:youtu\.be\/|youtube\.com\/watch\?(?:.*&)?v=)([\w-]{11})/)?.[1];
  return fromUrl ?? (track.sourceUrl ? null : track.id.match(/^lavalink:([\w-]{11})$/)?.[1] ?? null);
}

/** The id a share link uses for this song, or null if it can't be shared (such as files on this PC). */
export function shareId(track: Track): string | null {
  if (track.provider === "monochrome" || track.id.startsWith("monochrome:")) {
    const id = `mc.${track.id.replace(/^monochrome:/, "").replace(/:/g, ".")}`;
    return IDS.track.test(id) ? id : null;
  }
  return youtubeId(track);
}

export async function loadSharedTrack(id: string): Promise<Track> {
  return mapTrack((await apiFetch<{ item: any }>(`/api/v1/share/tracks/${id}`)).item);
}

export async function loadSharedPlaylist(id: string) {
  const json = await apiFetch<{ playlist: SavedPlaylist; owner: string }>(`/api/v1/share/playlists/${id}`);
  return { ...mapSavedPlaylistToUi(json.playlist), owner: json.owner };
}
export type SharedPlaylist = Awaited<ReturnType<typeof loadSharedPlaylist>>;
