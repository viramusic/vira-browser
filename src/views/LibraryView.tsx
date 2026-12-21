import ArtistAvatar from "@/components/ArtistAvatar";
import ArtistLink from "@/components/ArtistLink";
import { useContext } from "react";
import { ArtistContext } from "@/components/ArtistLink";
﻿import { CheckCircle2, Clock, LayoutGrid, Link2, List, Loader2, Plus, Search, Upload } from "lucide-react";
import { useMemo, useState, type ComponentType } from "react";
import type { BuiltInCollection, Track } from "@/types";
import { cn } from "@/lib/utils";
import { useActions } from "@/lib/actions";
import type { PlaylistsApi } from "@/lib/usePlaylists";
import { createAppleMusicPlaylist, previewAppleMusicPlaylist, type AppleMusicPreview, type AppleMusicImportProgress } from "@/lib/viraApi";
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

const AppleMusicIcon = ({ size = 15 }: { size?: number | string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M23.994 6.124a9.23 9.23 0 0 0-.215-2.352 3.696 3.696 0 0 0-.746-1.456 3.346 3.346 0 0 0-1.457-.747 9.165 9.165 0 0 0-2.351-.214C18.193 1.308 17.86 1.3 12 1.3s-6.193.008-7.225.055a9.165 9.165 0 0 0-2.351.214 3.346 3.346 0 0 0-1.457.747 3.696 3.696 0 0 0-.746 1.456 9.23 9.23 0 0 0-.215 2.352C-.002 7.156-.01 7.49-.01 13.35s.008 6.193.056 7.225c.022.8.094 1.59.215 2.352.128.543.382 1.04.746 1.457.417.364.914.618 1.457.746.761.121 1.552.193 2.351.215 1.032.047 1.366.055 7.225.055s6.193-.008 7.225-.055a9.165 9.165 0 0 0 2.351-.215 3.346 3.346 0 0 0 1.457-.746 3.696 3.696 0 0 0 .746-1.457 9.23 9.23 0 0 0 .215-2.352c.047-1.032.055-1.366.055-7.225s-.008-6.193-.055-7.225ZM9.557 17.928a2.58 2.58 0 0 1-2.58 2.58 2.58 2.58 0 0 1-2.58-2.58 2.58 2.58 0 0 1 2.058-2.527c.196-.039.398-.053.6-.042V8.82a.61.61 0 0 1 .487-.598l8.278-1.7a.61.61 0 0 1 .733.598v7.814a2.58 2.58 0 0 1-2.58 2.58 2.58 2.58 0 0 1-2.58-2.58 2.58 2.58 0 0 1 2.058-2.527c.196-.039.398-.053.6-.042V7.856l-5.094 1.047v8.996c0 .01 0 .02 0 .029Z"/>
  </svg>
);

const SoundCloudIcon = ({ size = 15 }: { size?: number | string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M1 14.5c0-.3.2-.5.5-.5s.5.2.5.5v3c0 .3-.2.5-.5.5s-.5-.2-.5-.5v-3Zm2.2-1.6c0-.3.2-.5.5-.5s.5.2.5.5v4.7c0 .3-.2.5-.5.5s-.5-.2-.5-.5v-4.7Zm2.2-.9c0-.3.2-.5.5-.5s.5.2.5.5v5.6c0 .3-.2.5-.5.5s-.5-.2-.5-.5V12Zm2.2-1.4c0-.3.2-.5.5-.5s.5.2.5.5v7c0 .3-.2.5-.5.5s-.5-.2-.5-.5v-7Zm2.2-1.9c0-.3.2-.5.5-.5s.5.2.5.5v8.9c0 .3-.2.5-.5.5s-.5-.2-.5-.5V8.7Zm2.2-1.2c0-.4.2-.6.6-.7A6.3 6.3 0 0 1 19 11.6a3.5 3.5 0 1 1 1.5 6.9h-7.4c-.4 0-.7-.3-.7-.7V7.5Z"/>
  </svg>
);

const YouTubeMusicIcon = ({ size = 15 }: { size?: number | string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 1.5a10.5 10.5 0 1 0 0 21 10.5 10.5 0 0 0 0-21Zm0 1.8a8.7 8.7 0 1 1 0 17.4 8.7 8.7 0 0 1 0-17.4Zm0 3a5.7 5.7 0 1 0 0 11.4 5.7 5.7 0 0 0 0-11.4Zm-1.6 2.9 4.7 2.8-4.7 2.8V9.2Z"/>
  </svg>
);

type ImportService = "apple_music" | "soundcloud" | "youtube_music";
const SERVICES: Record<ImportService, { label: string; icon: typeof AppleMusicIcon; placeholder: string }> = {
  apple_music: { label: "Apple Music", icon: AppleMusicIcon, placeholder: "https://music.apple.com/us/playlist/..." },
  soundcloud: { label: "SoundCloud", icon: SoundCloudIcon, placeholder: "https://soundcloud.com/artist/sets/..." },
  youtube_music: { label: "YouTube Music", icon: YouTubeMusicIcon, placeholder: "https://music.youtube.com/playlist?list=..." },
};

const songs = (n: number) => `${n} ${n === 1 ? "song" : "songs"}`;

function formatMs(ms: number) {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

type AppleImportState = {
  step: "input" | "previewing" | "preview" | "importing" | "done";
  url: string;
  preview: AppleMusicPreview | null;
  name: string;
  progress: { completed: number; total: number; matched: number; unmatched: number; current?: string };
  result: AppleMusicImportProgress | null;
  error: string | null;
};

const emptyAppleState: AppleImportState = {
  step: "input",
  url: "",
  preview: null,
  name: "",
  progress: { completed: 0, total: 0, matched: 0, unmatched: 0 },
  result: null,
  error: null,
};

export default function LibraryView({ playlistsApi, tracks, onPickFiles }: Props) {
  const openArtist = useContext(ArtistContext);
  const { navigate, playTracks } = useActions();
  const { playlists, create, importSpotify, refresh } = playlistsApi;
  const [filter, setFilter] = useState<Filter>("All");
  const [query, setQuery] = useState("");
  const [layout, setLayout] = useState(() => (localStorage.getItem(LAYOUT_KEY) === "list" ? "list" : "grid"));
  const [dialog, setDialog] = useState<"create" | "spotify" | "apple" | null>(null);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [apple, setApple] = useState<AppleImportState>(emptyAppleState);
  const [service, setService] = useState<ImportService>("apple_music");
  const svc = SERVICES[service];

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

  let entries: Entry[] = [];
  if (filter === "Albums" || filter === "Artists") {
    const artist = filter === "Artists";
    entries = (artist ? groups.artists : groups.albums).map((g) => ({
      key: `${g.name}__${g.artist}`,
      name: g.name,
      sub: artist ? songs(g.tracks.length) : g.artist,
      round: artist,
      art: artist ? <ArtistAvatar name={g.name} className="w-full" /> : <PlaylistArt cover={g.tracks[0].cover} />,
      open: () => artist ? openArtist(g.name) : playTracks(g.tracks),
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
  const openDialog = (d: "create" | "spotify" | "apple", service: ImportService = "apple_music") => {
    setService(service);
    setValue("");
    setError(null);
    setApple(emptyAppleState);
    setDialog(d);
  };
  const closeDialog = () => {
    if (busy || apple.step === "previewing" || apple.step === "importing") return;
    setDialog(null);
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

  const loadApplePreview = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = apple.url.trim();
    if (!url || apple.step === "previewing") return;
    setApple((s) => ({ ...s, step: "previewing", error: null, preview: null, result: null }));
    try {
      const preview = await previewAppleMusicPlaylist(url);
      setApple((s) => ({ ...s, step: "preview", preview, name: preview.title, error: null }));
    } catch (err) {
      setApple((s) => ({ ...s, step: "input", error: err instanceof Error ? err.message : "Could not load playlist." }));
    }
  };

  const runAppleImport = async () => {
    if (!apple.preview || apple.step === "importing") return;
    const name = apple.name.trim() || apple.preview.title;
    setApple((s) => ({
      ...s,
      step: "importing",
      error: null,
      progress: { completed: 0, total: s.preview?.trackCount || 0, matched: 0, unmatched: 0 },
      result: null,
    }));
    try {
      const result = await createAppleMusicPlaylist({ url: apple.preview.url, name }, (evt) => {
        if (evt.type === "progress" || evt.type === "start") {
          setApple((s) => ({
            ...s,
            progress: {
              completed: evt.completed ?? s.progress.completed,
              total: evt.total ?? s.progress.total,
              matched: evt.matched ?? s.progress.matched,
              unmatched: evt.unmatched ?? s.progress.unmatched,
              current: evt.current ? `${evt.current.title} — ${evt.current.artist}` : s.progress.current,
            },
          }));
        }
      });
      await refresh().catch(() => {});
      setApple((s) => ({ ...s, step: "done", result, error: null }));
    } catch (err) {
      setApple((s) => ({ ...s, step: "preview", error: err instanceof Error ? err.message : "Import failed." }));
    }
  };

  const creating = dialog === "create";
  const iconBtn = (label: string, Icon: ComponentType<{ size?: number | string; className?: string }>, onClick: () => void, pressed?: boolean) => (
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

  const applePct = apple.progress.total > 0 ? Math.round((apple.progress.completed / apple.progress.total) * 100) : 0;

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
        {iconBtn("Import an Apple Music playlist", AppleMusicIcon, () => openDialog("apple", "apple_music"))}
        {iconBtn("Import a SoundCloud playlist", SoundCloudIcon, () => openDialog("apple", "soundcloud"))}
        {iconBtn("Import a YouTube Music playlist", YouTubeMusicIcon, () => openDialog("apple", "youtube_music"))}
        {iconBtn("Import a Spotify playlist", Link2, () => openDialog("spotify"))}
        {iconBtn("Add music files", Upload, onPickFiles)}
        <button onClick={() => openDialog("create")} className="btn btn-accent">
          <Plus size={16} /> Create playlist
        </button>
      </div>

      {entries.length === 0 ? (
        <p className="py-24 text-center text-[14px] text-muted">
          {needle
            ? `Nothing here matches "${query.trim()}".`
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

      <Modal open={dialog === "create" || dialog === "spotify"} title={creating ? "Create playlist" : "Import a Spotify playlist"} onClose={closeDialog}>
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
            <button type="button" onClick={closeDialog} className="btn">
              Cancel
            </button>
            <button type="submit" disabled={!value.trim() || busy} className="btn btn-accent">
              {creating ? (busy ? "Creating..." : "Create playlist") : busy ? "Importing..." : "Import"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={dialog === "apple"}
        title={
          apple.step === "done" ? `${svc.label} import complete`
          : apple.step === "importing" ? "Importing playlist"
          : `Import a ${svc.label} playlist`
        }
        onClose={closeDialog}
        wide
      >
        {apple.step === "input" || apple.step === "previewing" ? (
          <form onSubmit={loadApplePreview}>
            <label className="block text-[13px] font-medium mb-2" htmlFor="apple-music-url">
              Playlist link
            </label>
            <input
              id="apple-music-url"
              autoFocus
              value={apple.url}
              maxLength={500}
              onChange={(e) => setApple((s) => ({ ...s, url: e.target.value, error: null }))}
              placeholder={svc.placeholder}
              className="field h-11"
            />
            <p className="mt-2 text-[12px] text-muted">Paste a public {svc.label} playlist link. No account needed. Links from Apple Music, SoundCloud and YouTube Music all work here.</p>
            {apple.error && <p role="alert" className="mt-2 text-[13px] text-danger">{apple.error}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={closeDialog} className="btn">Cancel</button>
              <button type="submit" disabled={!apple.url.trim() || apple.step === "previewing"} className="btn btn-accent">
                {apple.step === "previewing" ? (<><Loader2 size={15} className="animate-spin" /> Loading...</>) : "Load playlist"}
              </button>
            </div>
          </form>
        ) : apple.step === "preview" && apple.preview ? (
          <div>
            <div className="flex gap-4 items-start">
              <div className="w-28 h-28 shrink-0 rounded-xl overflow-hidden bg-hover">
                {apple.preview.artwork ? (
                  <img src={apple.preview.artwork} alt="" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-muted"><svc.icon size={28} /></div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted mb-1">{SERVICES[apple.preview.source as ImportService]?.label ?? svc.label} playlist</p>
                <p className="text-[18px] font-semibold text-primary leading-tight truncate" title={apple.preview.title}>{apple.preview.title}</p>
                {apple.preview.creator && <p className="mt-1 text-[13px] text-muted truncate">By {apple.preview.creator}</p>}
                <div className="mt-2 flex items-center gap-3 text-[12px] text-muted flex-wrap">
                  <span className="inline-flex items-center gap-1"><List size={13} /> {songs(apple.preview.trackCount)}</span>
                  <span className="inline-flex items-center gap-1"><Clock size={13} /> {apple.preview.totalDurationLabel}</span>
                </div>
                {apple.preview.description && <p className="mt-2 text-[12px] text-muted line-clamp-2">{apple.preview.description}</p>}
              </div>
            </div>

            {apple.preview.warnings.length > 0 && (
              <div className="mt-4 rounded-lg border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-[12px] text-amber-200">
                {apple.preview.warnings.map((w, i) => <p key={i}>{w}</p>)}
              </div>
            )}

            <div className="mt-5">
              <label className="block text-[13px] font-medium mb-2" htmlFor="apple-playlist-name">Playlist name</label>
              <input
                id="apple-playlist-name"
                value={apple.name}
                maxLength={120}
                onChange={(e) => setApple((s) => ({ ...s, name: e.target.value }))}
                className="field h-11"
                placeholder={apple.preview.title}
              />
              <p className="mt-2 text-[12px] text-muted">The playlist will be created on Vira{apple.preview.creator ? ` with creator attribution: ${apple.preview.creator}` : ""}.</p>
            </div>

            <div className="mt-5">
              <div className="flex items-center justify-between mb-2">
                <p className="text-[13px] font-medium">Songs</p>
                <p className="text-[12px] text-muted">{apple.preview.trackCount} tracks</p>
              </div>
              <div className="max-h-[280px] overflow-y-auto rounded-xl border border-white/10 bg-black/10">
                {apple.preview.tracks.map((t) => (
                  <div key={`${t.index}-${t.songId || t.title}`} className="flex items-center gap-3 px-3 py-2 border-b border-white/5 last:border-b-0">
                    <span className="w-7 text-right text-[12px] text-muted tabular-nums shrink-0">{t.index}</span>
                    <div className="w-9 h-9 rounded-md overflow-hidden bg-hover shrink-0">
                      {t.artwork ? <img src={t.artwork} alt="" className="w-full h-full object-cover" loading="lazy" /> : <div className="w-full h-full" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] text-primary truncate">
                        {t.title}
                        {t.explicit && <span className="ml-2 inline-flex items-center rounded px-1 py-px text-[9px] font-semibold align-middle bg-white/10 text-muted">E</span>}
                      </p>
                      <p className="text-[12px] text-muted truncate"><ArtistLink name={t.artist} />{t.album ? ` • ${t.album}` : ""}</p>
                    </div>
                    <span className="text-[12px] text-muted tabular-nums shrink-0">{formatMs(t.durationMs)}</span>
                  </div>
                ))}
              </div>
            </div>

            {apple.error && <p role="alert" className="mt-3 text-[13px] text-danger">{apple.error}</p>}

            <div className="mt-5 flex justify-between gap-2">
              <button type="button" onClick={() => setApple((s) => ({ ...s, step: "input", error: null }))} className="btn">Back</button>
              <div className="flex gap-2">
                <button type="button" onClick={closeDialog} className="btn">Cancel</button>
                <button type="button" onClick={runAppleImport} className="btn btn-accent">
                  Import playlist
                </button>
              </div>
            </div>
          </div>
        ) : apple.step === "importing" ? (
          <div>
            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 rounded-lg overflow-hidden bg-hover shrink-0">
                {apple.preview?.artwork ? <img src={apple.preview.artwork} alt="" className="w-full h-full object-cover" /> : null}
              </div>
              <div className="min-w-0">
                <p className="text-[14px] font-medium text-primary truncate">{apple.name || apple.preview?.title}</p>
                <p className="text-[12px] text-muted truncate">Matching songs to your Vira catalog…</p>
              </div>
            </div>

            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
              <div className="h-full bg-white/80 rounded-full transition-[width] duration-200" style={{ width: `${applePct}%` }} />
            </div>
            <div className="mt-2 flex items-center justify-between text-[12px] text-muted">
              <span>{apple.progress.completed} / {apple.progress.total} songs checked</span>
              <span>{applePct}%</span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 text-[12px]">
              <div className="rounded-lg bg-white/5 px-3 py-2">
                <p className="text-muted">Matched</p>
                <p className="text-[18px] font-semibold text-primary mt-0.5">{apple.progress.matched}</p>
              </div>
              <div className="rounded-lg bg-white/5 px-3 py-2">
                <p className="text-muted">Unmatched</p>
                <p className="text-[18px] font-semibold text-primary mt-0.5">{apple.progress.unmatched}</p>
              </div>
            </div>
            {apple.progress.current && (
              <p className="mt-3 text-[12px] text-muted truncate">Checking: {apple.progress.current}</p>
            )}
          </div>
        ) : apple.step === "done" && apple.result ? (
          <div>
            <div className="flex items-start gap-3">
              <CheckCircle2 size={20} className="text-green-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-[15px] font-medium text-primary">Playlist imported</p>
                <p className="mt-1 text-[13px] text-muted">
                  "{apple.result.playlist?.name || apple.name}" was created on Vira.
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-3 text-[12px]">
              <div className="rounded-lg bg-white/5 px-3 py-2">
                <p className="text-muted">Imported</p>
                <p className="text-[18px] font-semibold text-primary mt-0.5">{apple.result.imported ?? 0}</p>
              </div>
              <div className="rounded-lg bg-white/5 px-3 py-2">
                <p className="text-muted">Matched</p>
                <p className="text-[18px] font-semibold text-primary mt-0.5">{apple.result.matched ?? 0}</p>
              </div>
              <div className="rounded-lg bg-white/5 px-3 py-2">
                <p className="text-muted">Unmatched</p>
                <p className="text-[18px] font-semibold text-primary mt-0.5">{apple.result.unmatched ?? 0}</p>
              </div>
            </div>

            {apple.result.warnings && apple.result.warnings.length > 0 && (
              <div className="mt-4 rounded-lg border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-[12px] text-amber-200">
                {apple.result.warnings.map((w, i) => <p key={i}>{w}</p>)}
              </div>
            )}

            {apple.result.unmatchedTracks && apple.result.unmatchedTracks.length > 0 && (
              <div className="mt-4">
                <p className="text-[13px] font-medium mb-2">Unmatched songs</p>
                <div className="max-h-[180px] overflow-y-auto rounded-xl border border-white/10 bg-black/10">
                  {apple.result.unmatchedTracks.map((t) => (
                    <div key={`${t.index}-${t.title}`} className="flex items-center gap-3 px-3 py-2 border-b border-white/5 last:border-b-0 text-[12px]">
                      <span className="w-7 text-right text-muted tabular-nums shrink-0">{t.index}</span>
                      <span className="text-primary truncate">{t.title}</span>
                      <span className="text-muted truncate">— <ArtistLink name={t.artist} /></span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={closeDialog} className="btn">Close</button>
              {apple.result.playlist?.id && (
                <button
                  type="button"
                  onClick={() => { const id = apple.result?.playlist?.id; setDialog(null); if (id) navigate({ view: "collection", id }); }}
                  className="btn btn-accent"
                >
                  Open playlist
                </button>
              )}
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
