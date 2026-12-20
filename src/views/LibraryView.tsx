import { LayoutGrid, Link2, List, Plus, Search, Upload } from "lucide-react";
import { useMemo, useState } from "react";
import type { BuiltInCollection, Track } from "@/types";
import { cn } from "@/lib/utils";
import { useActions } from "@/lib/actions";
import type { PlaylistsApi } from "@/lib/usePlaylists";
import CollectionArt, { PlaylistArt } from "@/components/CollectionArt";
import Modal from "@/components/Modal";

const FILTERS = ["All", "Playlists", "Albums", "Artists"] as const;
type Filter = (typeof FILTERS)[number];
const LAYOUT_KEY = "vira.library.layout";
const BUILT_INS: Array<[BuiltInCollection, string]> = [
  ["liked", "Liked songs"],
  ["recent", "Recently played"],
  ["local", "On this device"],
];
// Placeholder names that shouldn't become an album or artist card.
const NOT_ARTISTS = ["Local File", "Unknown Artist"];
const NOT_ALBUMS = ["Local Files", "Unknown Album", "Audius", "Playlist", "Spotify Playlist"];

interface Props {
  playlistsApi: PlaylistsApi;
  tracks: Record<BuiltInCollection, Track[]>;
  onPickFiles: () => void;
}

type Entry = { key: string; name: string; sub: string; art: React.ReactNode; round?: boolean; open: () => void };
type Group = { name: string; artist: string; tracks: Track[] };

const songs = (n: number) => `${n} ${n === 1 ? "song" : "songs"}`;

export default function LibraryView({ playlistsApi, tracks, onPickFiles }: Props) {
  const { navigate, playTracks } = useActions();
  const { playlists, create, importSpotify } = playlistsApi;
  const [filter, setFilter] = useState<Filter>("All");
  const [query, setQuery] = useState("");
  const [layout, setLayout] = useState(() => (localStorage.getItem(LAYOUT_KEY) === "list" ? "list" : "grid"));
  const [dialog, setDialog] = useState<"create" | "spotify" | null>(null);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Albums and artists come from songs you keep: liked, on this device, and in playlists.
  const groups = useMemo(() => {
    const seen = new Set<string>();
    const albums = new Map<string, Group>();
    const artists = new Map<string, Group>();
    const put = (map: Map<string, Group>, key: string, name: string, t: Track) => {
      const g = map.get(key) ?? { name, artist: t.artist, tracks: [] };
      g.tracks.push(t);
      map.set(key, g);
    };
    for (const t of [...tracks.liked, ...tracks.local, ...playlists.flatMap((p) => p.tracks)]) {
      const id = `${t.title}__${t.artist}`.toLowerCase();
      if (seen.has(id)) continue;
      seen.add(id);
      if (t.artist && !NOT_ARTISTS.includes(t.artist)) put(artists, t.artist.toLowerCase(), t.artist, t);
      if (t.album && !NOT_ALBUMS.includes(t.album)) put(albums, `${t.album}__${t.artist}`.toLowerCase(), t.album, t);
    }
    return { albums: [...albums.values()], artists: [...artists.values()] };
  }, [tracks, playlists]);

  let entries: Entry[];
  if (filter === "Albums" || filter === "Artists") {
    const artist = filter === "Artists";
    entries = (artist ? groups.artists : groups.albums).map((g) => ({
      key: `${g.name}__${g.artist}`,
      name: g.name,
      sub: artist ? songs(g.tracks.length) : g.artist,
      round: artist,
      art: <PlaylistArt cover={g.tracks[0].cover} />,
      open: () => playTracks(g.tracks),
    }));
  } else {
    entries = playlists.map((p) => ({
      key: p.id,
      name: p.name,
      sub: songs(p.trackCount),
      art: <PlaylistArt cover={p.cover} />,
      open: () => navigate({ view: "collection", id: p.id }),
    }));
    if (filter === "All") {
      entries.unshift(
        ...BUILT_INS.map(([id, name]) => ({
          key: id,
          name,
          sub: songs(tracks[id].length),
          art: <CollectionArt kind={id} />,
          open: () => navigate({ view: "collection", id }),
        })),
      );
    }
  }
  const needle = query.trim().toLowerCase();
  if (needle) entries = entries.filter((e) => `${e.name} ${e.sub}`.toLowerCase().includes(needle));

  const pickLayout = (next: "grid" | "list") => {
    localStorage.setItem(LAYOUT_KEY, next);
    setLayout(next);
  };
  const openDialog = (d: "create" | "spotify") => {
    setValue("");
    setError(null);
    setDialog(d);
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = value.trim();
    if (!v || busy) return;
    setBusy(true);
    setError(null);
    try {
      const id = dialog === "create" ? await create(v) : await importSpotify(v);
      setDialog(null);
      navigate({ view: "collection", id });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import failed");
    } finally {
      setBusy(false);
    }
  };

  const creating = dialog === "create";
  const iconBtn = (label: string, Icon: typeof List, onClick: () => void, pressed?: boolean) => (
    <button
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      onClick={onClick}
      className={cn("btn w-[44px] px-0", pressed === false && "text-muted")}
    >
      <Icon size={15} />
    </button>
  );

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="flex items-center gap-2 flex-wrap">
        {FILTERS.map((f) => (
          <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)} className={cn("btn", filter === f && "btn-accent")}>
            {f}
          </button>
        ))}
        <div className="flex-1" />
        <div className="relative w-[200px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search library" aria-label="Search library" className="field h-8 pl-8" />
        </div>
        {iconBtn("Grid", LayoutGrid, () => pickLayout("grid"), layout === "grid")}
        {iconBtn("List", List, () => pickLayout("list"), layout === "list")}
        {iconBtn("Import a Spotify playlist", Link2, () => openDialog("spotify"))}
        {iconBtn("Add music files", Upload, onPickFiles)}
        <button onClick={() => openDialog("create")} className="btn btn-accent">
          <Plus size={16} /> Create playlist
        </button>
      </div>

      {entries.length === 0 ? (
        <p className="py-24 text-center text-[14px] text-muted">
          {needle
            ? `Nothing here matches “${query.trim()}”.`
            : filter === "Playlists"
              ? "You have no playlists yet. Create one to get started."
              : `${filter} show up here once you like songs or add them to a playlist.`}
        </p>
      ) : layout === "grid" ? (
        <div className="mt-6 grid gap-6 grid-cols-[repeat(auto-fill,minmax(176px,1fr))] max-md:grid-cols-2 max-md:gap-4">
          {entries.map((e) => (
            <button key={e.key} onClick={e.open} className="group text-left min-w-0 rounded-lg">
              <span className={cn("block overflow-hidden transition-[filter] group-hover:brightness-95", e.round ? "rounded-full" : "rounded-lg")}>{e.art}</span>
              <span className="block mt-2.5 text-[14px] font-medium text-primary truncate">{e.name}</span>
              <span className="block mt-1 text-[13px] text-muted truncate">{e.sub}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="mt-5 -mx-2">
          {entries.map((e) => (
            <button key={e.key} onClick={e.open} className="w-full flex items-center gap-4 p-2 rounded-xl hover:bg-hover text-left">
              <span className={cn("block w-12 h-12 shrink-0 overflow-hidden", e.round ? "rounded-full" : "rounded-lg")}>{e.art}</span>
              <span className="min-w-0">
                <span className="block text-[14px] font-medium text-primary truncate">{e.name}</span>
                <span className="block mt-0.5 text-[13px] text-muted truncate">{e.sub}</span>
              </span>
            </button>
          ))}
        </div>
      )}

      <Modal open={dialog !== null} title={creating ? "Create playlist" : "Import a Spotify playlist"} onClose={() => setDialog(null)}>
        <form onSubmit={submit}>
          <label className="block text-[13px] font-medium mb-2" htmlFor="library-dialog-input">
            {creating ? "Name" : "Playlist link"}
          </label>
          <input
            id="library-dialog-input"
            autoFocus
            value={value}
            maxLength={creating ? 80 : 500}
            onChange={(e) => setValue(e.target.value)}
            placeholder={creating ? "Late night drive" : "https://open.spotify.com/playlist/..."}
            className="field h-11"
          />
          {error && (
            <p role="alert" className="mt-2 text-[13px] text-danger">
              {error}
            </p>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={() => setDialog(null)} className="btn">
              Cancel
            </button>
            <button type="submit" disabled={!value.trim() || busy} className="btn btn-accent">
              {creating ? (busy ? "Creating…" : "Create playlist") : busy ? "Importing…" : "Import"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
