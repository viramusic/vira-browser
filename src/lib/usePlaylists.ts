import { useCallback, useEffect, useRef, useState } from "react";
import type { Track } from "@/types";
import { getSession } from "@/lib/auth";
import {
  addTrackToMyPlaylist,
  apiFetch,
  deleteMyPlaylist,
  getMyPlaylists,
  mapSavedPlaylistToUi,
  removeTrackFromMyPlaylist,
  saveMyPlaylist,
  updateMyPlaylist,
} from "@/lib/viraApi";
import { uid } from "@/lib/utils";

export type PlaylistUi = {
  id: string;
  name: string;
  description: string;
  cover: string;
  trackCount: number;
  tracks: Track[];
  source?: string;
  sourcePlaylistId?: string;
  isPublic?: boolean; // anyone with the link can see it
};

const storageKey = (userId: string | null) => `vira.playlists.v1.${userId ?? "guest"}`;

function loadLocal(userId: string | null): PlaylistUi[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKey(userId)) || "[]");
    return Array.isArray(parsed) ? parsed.filter((p) => typeof p?.id === "string" && typeof p?.name === "string") : [];
  } catch {
    return [];
  }
}

// Playlists that only exist on this device (created offline, or imported while the API was down).
const isLocalOnly = (id: string) => id.startsWith("sp_") || id.startsWith("local_");

/** A streamable or page URL that still works after a restart. */
const lastingUrl = (t: Track) =>
  t.sourceUrl || (t.source && /^https?:/.test(t.source) && !t.source.includes("asset.localhost") && !t.provider ? t.source : null);

const toApiTrack = (t: Track) => ({
  title: t.title,
  artistName: t.artist || "Unknown Artist",
  albumTitle: t.album || null,
  artwork: t.cover || null,
  duration: Math.round(t.duration || 0),
  provider: t.provider || null,
  providerId: t.id || null,
  sourceUrl: lastingUrl(t),
});

export function usePlaylists(userId: string | null) {
  const [playlists, setPlaylists] = useState<PlaylistUi[]>(() => loadLocal(userId));
  const [loading, setLoading] = useState(true);
  const ref = useRef(playlists);
  ref.current = playlists;

  useEffect(() => {
    try {
      localStorage.setItem(storageKey(userId), JSON.stringify(playlists));
    } catch {
      /* storage full: the server copy is still correct */
    }
  }, [playlists, userId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const session = await getSession().catch(() => null);
      if (session?.token) {
        try {
          const list = await getMyPlaylists();
          if (cancelled) return;
          const remote = list.map(mapSavedPlaylistToUi);
          setPlaylists((prev) => [...prev.filter((p) => isLocalOnly(p.id)), ...remote]);
        } catch {
          /* API unavailable: keep the local copy */
        }
      }
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const patch = useCallback((id: string, fn: (p: PlaylistUi) => PlaylistUi) => {
    setPlaylists((prev) => prev.map((p) => (p.id === id ? fn(p) : p)));
  }, []);

  const create = useCallback(async (name: string): Promise<string> => {
    let created: PlaylistUi;
    try {
      created = mapSavedPlaylistToUi(await saveMyPlaylist({ name, tracks: [] }));
    } catch {
      created = { id: uid("local"), name, description: "", cover: "", trackCount: 0, tracks: [] };
    }
    setPlaylists((prev) => [created, ...prev]);
    return created.id;
  }, []);

  const update = useCallback(
    async (id: string, input: { name: string; description: string; cover: string }) => {
      patch(id, (p) => ({ ...p, ...input }));
      if (isLocalOnly(id)) return;
      await updateMyPlaylist(id, {
        name: input.name,
        description: input.description || null,
        artwork: input.cover || null,
      });
    },
    [patch],
  );

  const setPublic = useCallback(
    async (id: string, isPublic: boolean) => {
      if (isLocalOnly(id)) throw new Error("This playlist is only saved on this PC, so it can't be shared.");
      await updateMyPlaylist(id, { isPublic });
      patch(id, (p) => ({ ...p, isPublic }));
    },
    [patch],
  );

  /** Keep a copy of someone else's shared playlist. */
  const saveCopy = useCallback(async (source: { name: string; description: string; cover: string; tracks: Track[] }) => {
    const saved = mapSavedPlaylistToUi(
      await saveMyPlaylist({ name: source.name, description: source.description, artwork: source.cover || null, tracks: source.tracks.map(toApiTrack) }),
    );
    setPlaylists((prev) => [saved, ...prev.filter((p) => p.id !== saved.id)]);
    return saved.id;
  }, []);

  const remove = useCallback(async (id: string) => {
    setPlaylists((prev) => prev.filter((p) => p.id !== id));
    if (!isLocalOnly(id)) await deleteMyPlaylist(id);
  }, []);

  const addTrack = useCallback(
    async (id: string, track: Track) => {
      const target = ref.current.find((p) => p.id === id);
      if (!target || target.tracks.some((t) => t.id === track.id)) return;
      let rowId: string | undefined;
      if (!isLocalOnly(id)) rowId = (await addTrackToMyPlaylist(id, toApiTrack(track))).item?.id;
      const added: Track = { ...track, rowId, queueSource: undefined };
      patch(id, (p) => (p.tracks.some((t) => t.id === track.id) ? p : { ...p, tracks: [...p.tracks, added], trackCount: p.tracks.length + 1 }));
    },
    [patch],
  );

  const removeTrack = useCallback(
    async (id: string, track: Track) => {
      const before = ref.current.find((p) => p.id === id)?.tracks;
      patch(id, (p) => {
        const i = p.tracks.findIndex((t) => (track.rowId ? t.rowId === track.rowId : t.id === track.id));
        if (i < 0) return p;
        const tracks = p.tracks.filter((_, n) => n !== i);
        return { ...p, tracks, trackCount: tracks.length };
      });
      if (isLocalOnly(id)) return;
      try {
        await removeTrackFromMyPlaylist(id, track.rowId ?? track.id);
      } catch (err) {
        if (before) patch(id, (p) => ({ ...p, tracks: before, trackCount: before.length }));
        throw err;
      }
    },
    [patch],
  );

  const importSpotify = useCallback(async (url: string): Promise<string> => {
    const json = await apiFetch<{ playlist?: any; items?: any[] }>(
      `/api/v1/import/spotify/playlist?url=${encodeURIComponent(url)}`,
    );
    const name = json.playlist?.name || "Imported Spotify playlist";
    const description = json.playlist?.owner ? `Imported from Spotify - ${json.playlist.owner}` : "Imported from Spotify";
    const sourcePlaylistId = json.playlist?.id || undefined;
    const tracks: Track[] = (json.items || []).map((t: any) => ({
      id: t.id,
      title: t.title,
      artist: t.artist,
      album: t.album || name,
      duration: t.duration || 0,
      cover: t.artwork || `https://picsum.photos/seed/${encodeURIComponent(t.title)}/400/400`,
      sourceUrl: t.sourceUrl || undefined,
      provider: t.provider || "spotify",
    }));
    let pl: PlaylistUi;
    try {
      pl = mapSavedPlaylistToUi(
        await saveMyPlaylist({
          name,
          description,
          artwork: json.playlist?.artwork || null,
          source: "spotify",
          sourcePlaylistId: sourcePlaylistId ?? null,
          tracks: tracks.map(toApiTrack),
        }),
      );
    } catch {
      pl = {
        id: `sp_${sourcePlaylistId || Date.now()}`,
        name,
        description,
        cover: json.playlist?.artwork || "",
        trackCount: tracks.length,
        tracks,
      };
    }
    pl = { ...pl, source: "spotify", sourcePlaylistId };
    setPlaylists((prev) => [
      pl,
      ...prev.filter((p) => p.id !== pl.id && !(sourcePlaylistId && p.sourcePlaylistId === sourcePlaylistId)),
    ]);
    return pl.id;
  }, []);

  const refresh = useCallback(async () => {
    const session = await getSession().catch(() => null);
    if (!session?.token) return;
    try {
      const list = await getMyPlaylists();
      const remote = list.map(mapSavedPlaylistToUi);
      setPlaylists((prev) => [...prev.filter((p) => isLocalOnly(p.id)), ...remote]);
    } catch {
      /* keep local */
    }
  }, []);

  return { playlists, loading, create, update, setPublic, saveCopy, remove, addTrack, removeTrack, importSpotify, refresh };
}

export type PlaylistsApi = ReturnType<typeof usePlaylists>;
