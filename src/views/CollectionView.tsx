import ArtistLink from "@/components/ArtistLink";
import TrackArt from "@/components/TrackArt";
import { ArrowDownWideNarrow, Check, Image as ImageIcon, ListMusic, ListPlus, Link2, Pencil, Pin, PinOff, Play, Plus, Search, Shuffle, Trash2, Upload } from "lucide-react";
import { cachedMixes, type Mix } from "@/lib/mixes";
import { useMemo, useRef, useState } from "react";
import type { BuiltInCollection, DoubleClickAction, Track } from "@/types";
import { cn, formatTime } from "@/lib/utils";
import { linkFor } from "@/lib/share";
import { useActions } from "@/lib/actions";
import type { PlaylistsApi } from "@/lib/usePlaylists";
import { useLayout } from "@/lib/layout";
import CollectionArt, { collectionTint, PlaylistArt } from "@/components/CollectionArt";
import Modal from "@/components/Modal";
import TrackMenu, { openTrackMenu } from "@/components/TrackMenu";

interface Props {
  id: string;
  ownerName: string;
  tracks: Record<BuiltInCollection, Track[]>;
  playlistsApi: PlaylistsApi;
  pinned: boolean;
  doubleClickAction: DoubleClickAction;
  onTogglePin: () => void;
  onPickFiles: () => void;
  onOpenSearch: () => void;
  onNotice: (message: string) => void;
  userId: string | null;
  onSaveMix: (mix: Mix) => Promise<void>;
}

const BUILT_IN: Record<BuiltInCollection, { name: string; emptyTitle: string; emptyHint: string }> = {
  liked: { name: "Liked songs", emptyTitle: "No liked songs yet", emptyHint: "Tap the heart on a song to keep it here" },
  recent: { name: "Recently played", emptyTitle: "Nothing played yet", emptyHint: "Songs you play show up here" },
  local: { name: "On this device", emptyTitle: "No music files yet", emptyHint: "Add MP3, WAV, FLAC or M4A files from your computer" },
};
const SORTS = { order: "Default order", title: "Title", artist: "Artist", duration: "Duration" } as const;
type Sort = keyof typeof SORTS;

function totalTime(tracks: Track[]) {
  const s = tracks.reduce((n, t) => n + (t.duration || 0), 0);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h} hr ${m} min` : `${m} min ${Math.floor(s % 60)} sec`;
}

export default function CollectionView({
  id,
  ownerName,
  tracks,
  playlistsApi,
  pinned,
  doubleClickAction,
  onTogglePin,
  onPickFiles,
  onOpenSearch,
  onNotice,
  userId,
  onSaveMix,
}: Props) {
  const { play, playTracks, queueTracks, currentTrackId, navigate } = useActions();
  const { playlists, loading, update, remove, removeTrack, setPublic } = playlistsApi;
  const builtIn = id in BUILT_IN ? (id as BuiltInCollection) : null;
  // My Mixes live on this device for a day; they open like a playlist and can be saved as one.
  const mix = useMemo(() => (id.startsWith("mix:") ? cachedMixes(userId).find((m) => m.id === id) ?? null : null), [id, userId]);
  const [mixSaved, setMixSaved] = useState<"saving" | "saved" | null>(null);
  const playlist = builtIn || mix ? null : playlists.find((p) => p.id === id) ?? null;
  const layout = useLayout();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("order");
  const [dialog, setDialog] = useState<"edit" | "delete" | "share" | null>(null);
  const [draft, setDraft] = useState({ name: "", description: "", cover: "" });
  const coverRef = useRef<HTMLInputElement>(null);

  const all = builtIn ? tracks[builtIn] : mix ? mix.tracks : playlist?.tracks;
  const list = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const out = (all ?? []).filter((t) => !needle || `${t.title} ${t.artist} ${t.album}`.toLowerCase().includes(needle));
    if (sort === "duration") out.sort((a, b) => a.duration - b.duration);
    else if (sort !== "order") out.sort((a, b) => a[sort].localeCompare(b[sort]));
    return out;
  }, [all, query, sort]);

  if (!all) {
    return (
      <p className="p-6 pt-24 text-center text-[14px] text-muted">
        {id.startsWith("mix:") ? "This mix has been refreshed. Open it again from Home." : loading ? "Loading playlist…" : "This playlist no longer exists."}
      </p>
    );
  }

  const name = builtIn ? BUILT_IN[builtIn].name : mix ? mix.name : playlist!.name;
  const description = mix ? `Made for you: ${mix.artist} and artists like them. Refreshes every day.` : playlist?.description;
  const empty = all.length === 0;
  const tint = layout === "classic" ? "transparent" : builtIn
    ? `color-mix(in srgb, ${collectionTint(builtIn)} var(--tint), var(--bg-panel))`
    : "color-mix(in srgb, var(--accent-strong) 26%, var(--bg-panel))";

  const shufflePlay = () => {
    const mixed = [...list];
    for (let i = mixed.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [mixed[i], mixed[j]] = [mixed[j], mixed[i]];
    }
    playTracks(mixed);
  };
  const addAllToQueue = () => {
    queueTracks(list);
    onNotice(`Added ${list.length} ${list.length === 1 ? "song" : "songs"} to the queue`);
  };
  const openEdit = () => {
    if (!playlist) return;
    setDraft({ name: playlist.name, description: playlist.description, cover: playlist.cover });
    setDialog("edit");
  };
  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next = { name: draft.name.trim(), description: draft.description.trim(), cover: draft.cover };
    if (!next.name) return;
    setDialog(null);
    try {
      await update(id, next);
    } catch {
      onNotice("Changed on this device, but the server didn't accept it.");
    }
  };
  const confirmDelete = async () => {
    setDialog(null);
    navigate({ view: "library" });
    try {
      await remove(id);
    } catch {
      onNotice(`Couldn't delete “${name}” on the server, so it may come back.`);
    }
  };
  const share = async () => {
    setDialog(null);
    try {
      if (!playlist?.isPublic) await setPublic(id, true);
      await navigator.clipboard.writeText(linkFor({ type: "playlist", id }));
      onNotice("Playlist link copied");
    } catch (err) {
      onNotice(err instanceof Error ? err.message : "Couldn't share this playlist. Try again.");
    }
  };
  const stopSharing = async () => {
    setDialog(null);
    try {
      await setPublic(id, false);
      onNotice("The link no longer works");
    } catch {
      onNotice("Couldn't stop sharing. Try again.");
    }
  };
  const pickCover = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setDraft((d) => ({ ...d, cover: String(reader.result) }));
    reader.readAsDataURL(file);
  };
  const iconBtn = (label: string, icon: React.ReactNode, onClick: () => void) => (
    <button onClick={onClick} className="btn w-[44px] px-0" aria-label={label} title={label}>
      {icon}
    </button>
  );

  return (
    <div className="h-full overflow-y-auto">
      <div className="vira-collection min-h-full flex flex-col p-6" style={{ backgroundImage: `linear-gradient(${tint}, ${tint} 90px, transparent 230px)` }}>
        <div className="vira-collection-header flex items-end gap-5">
          {builtIn ? (
            <CollectionArt kind={builtIn} className="vira-collection-cover w-[140px] shrink-0 rounded-lg overflow-hidden" />
          ) : (
            <PlaylistArt cover={mix ? mix.cover : playlist!.cover} className="vira-collection-cover w-[140px] shrink-0 rounded-lg" />
          )}
          <div className="min-w-0">
            {mix && <p className="text-[12px] font-semibold uppercase tracking-wide text-primary/70">Mix</p>}
            <h1 className={layout === "studio" ? "vira-collection-title display text-[60px] leading-[1.05] text-primary truncate" : "vira-collection-title text-[46px] leading-[1.15] font-bold tracking-[-0.04em] text-primary truncate"}>{name}</h1>
            {description && <p className="text-[13px] text-primary/70 truncate mt-1">{description}</p>}
            <p className="vira-collection-info text-[13px] text-primary/75 mt-1">
              <span className="text-[16px]">{mix ? "Vira" : ownerName}</span> · {all.length} {all.length === 1 ? "track" : "tracks"} · {totalTime(all)}
            </p>
          </div>
        </div>

        <div className="vira-collection-tools mt-4 flex items-center gap-2 flex-wrap">
          <button disabled={list.length === 0} onClick={() => playTracks(list)} className="btn btn-accent px-5">
            <Play size={14} fill="currentColor" /> Play all
          </button>
          <button disabled={list.length === 0} onClick={shufflePlay} aria-label="Shuffle and play" title="Shuffle and play" className="btn w-[52px] px-0">
            <Shuffle size={16} />
          </button>
          {playlist && (
            <>
              {iconBtn(pinned ? "Unpin playlist" : "Pin playlist", pinned ? <PinOff size={15} /> : <Pin size={15} />, onTogglePin)}
              {iconBtn("Edit playlist", <Pencil size={15} />, openEdit)}
              {iconBtn("Share playlist", <Link2 size={15} />, () => setDialog("share"))}
              {iconBtn("Delete playlist", <Trash2 size={15} />, () => setDialog("delete"))}
            </>
          )}
          {mix && (
            <button
              disabled={!!mixSaved}
              onClick={() => {
                setMixSaved("saving");
                onSaveMix(mix).then(
                  () => setMixSaved("saved"),
                  () => {
                    setMixSaved(null);
                    onNotice("Couldn't save this mix. Try again.");
                  },
                );
              }}
              className="btn"
            >
              {mixSaved === "saved" ? <Check size={15} /> : <ListPlus size={15} />} {mixSaved === "saved" ? "Saved to Library" : "Save to Library"}
            </button>
          )}
          {builtIn === "local" && (
            <button onClick={onPickFiles} className="btn">
              <Upload size={15} /> Add files
            </button>
          )}
          <div className="flex-1" />
          <div className="relative w-[200px]">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search in playlist"
              aria-label="Search in playlist"
              className="field h-8 pl-8"
            />
          </div>
          <button disabled={list.length === 0} onClick={addAllToQueue} className="btn">
            <Plus size={16} /> Add to queue
          </button>
          <label className={cn("btn relative", empty && "opacity-50", sort === "order" && "w-[52px] px-0")} title="Sort">
            <ArrowDownWideNarrow size={15} /> {sort !== "order" && SORTS[sort]}
            <select
              value={sort}
              disabled={empty}
              onChange={(e) => setSort(e.target.value as Sort)}
              aria-label="Sort songs"
              className="absolute inset-0 w-full opacity-0 cursor-pointer"
            >
              {Object.entries(SORTS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {list.length === 0 ? (
          <div className="mt-10 flex-1 min-h-[280px] rounded-2xl bg-surface flex flex-col items-center justify-center text-center px-6">
            <ListMusic size={32} className="mb-3" />
            <h2 className="text-[15px] font-medium">
              {!empty ? `No songs match “${query.trim()}”` : builtIn ? BUILT_IN[builtIn].emptyTitle : "This playlist is empty"}
            </h2>
            {empty && <p className="mt-1.5 text-[13px] text-muted">{builtIn ? BUILT_IN[builtIn].emptyHint : "Search for songs to add"}</p>}
            {empty && (
              <button onClick={builtIn === "local" ? onPickFiles : onOpenSearch} className="btn btn-accent mt-5">
                {builtIn === "local" ? "Add files" : "Search for songs"}
              </button>
            )}
          </div>
        ) : (
          <div className="vira-collection-songs mt-8 -mx-2">
            {list.map((t, i) => {
              const extra = playlist && {
                label: "Remove from playlist",
                run: () => void removeTrack(id, t).catch(() => onNotice(`Couldn't remove “${t.title}”. Try again.`)),
              };
              return (
              <div
                onContextMenu={(e) => openTrackMenu(e, t, extra)}
                key={`${t.rowId ?? t.id}-${i}`}
                onDoubleClick={() => (doubleClickAction === "play" ? playTracks(list, i) : play(t, doubleClickAction))}
                className="vira-track group grid grid-cols-[32px_44px_minmax(0,1.6fr)_minmax(0,1fr)_48px_28px] items-center gap-3 px-2 py-1.5 rounded-xl hover:bg-hover transition-colors"
              >
                <button
                  onClick={() => playTracks(list, i)}
                  aria-label={`Play ${t.title}`}
                  className="vira-track-number h-8 rounded-lg flex items-center justify-center text-[13px] tabular-nums text-muted"
                >
                  <span className="group-hover:hidden">{i + 1}</span>
                  <Play size={14} fill="currentColor" className="hidden group-hover:block text-primary" />
                </button>
                <TrackArt cover={t.cover} className="vira-track-cover w-11 h-11 rounded-lg" />
                <div className="min-w-0">
                  <div className={cn("vira-track-title text-[14px] font-medium truncate", currentTrackId === t.id ? "text-accent" : "text-primary")}>{t.title}</div>
                  <div className="vira-track-artist text-[13px] text-muted truncate mt-0.5"><ArtistLink name={t.artist} /></div>
                </div>
                <div className="vira-track-album text-[13px] text-muted truncate">{t.album}</div>
                <div className="vira-track-time text-[13px] text-muted tabular-nums text-right">{formatTime(t.duration)}</div>
                <TrackMenu track={t} remove={extra} />
              </div>
              );
            })}
          </div>
        )}
      </div>

      <Modal open={dialog === "edit"} title="Edit playlist" onClose={() => setDialog(null)} wide>
        <form onSubmit={saveEdit} className="grid grid-cols-[168px_1fr] gap-5">
          <div>
            <PlaylistArt cover={draft.cover} className="w-full rounded-lg" />
            <input ref={coverRef} type="file" accept="image/*" className="hidden" onChange={pickCover} />
            <button type="button" onClick={() => coverRef.current?.click()} className="btn w-full mt-2">
              <ImageIcon size={14} /> Choose image
            </button>
            {draft.cover && (
              <button type="button" onClick={() => setDraft((d) => ({ ...d, cover: "" }))} className="w-full mt-2 text-[13px] text-muted hover:text-primary">
                Remove image
              </button>
            )}
          </div>
          <div className="space-y-4">
            <label className="block text-[13px] font-medium">
              Name
              <input value={draft.name} maxLength={80} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} className="field mt-1.5 font-normal" />
            </label>
            <label className="block text-[13px] font-medium">
              Description
              <textarea
                value={draft.description}
                maxLength={300}
                rows={4}
                onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
                className="field h-auto py-2 mt-1.5 resize-none font-normal"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDialog(null)} className="btn">
                Cancel
              </button>
              <button type="submit" disabled={!draft.name.trim()} className="btn btn-accent">
                Save changes
              </button>
            </div>
          </div>
        </form>
      </Modal>

      <Modal open={dialog === "share"} title="Share playlist" onClose={() => setDialog(null)}>
        <p className="text-[14px]">
          {playlist?.isPublic
            ? "Anyone with the link can see this playlist and its songs."
            : "This lets anyone with the link see this playlist, its songs and your username. You can stop sharing at any time."}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          {playlist?.isPublic && (
            <button onClick={() => void stopSharing()} className="btn">
              Stop sharing
            </button>
          )}
          <button onClick={() => void share()} className="btn btn-accent">
            <Link2 size={15} /> {playlist?.isPublic ? "Copy link" : "Share and copy link"}
          </button>
        </div>
      </Modal>

      <Modal open={dialog === "delete"} title="Delete playlist" onClose={() => setDialog(null)}>
        <p className="text-[14px]">Delete “{name}”? You can't undo this.</p>
        <div className="mt-5 flex justify-end gap-2">
          <button onClick={() => setDialog(null)} className="btn">
            Cancel
          </button>
          <button onClick={() => void confirmDelete()} className="btn btn-danger">
            Delete playlist
          </button>
        </div>
      </Modal>
    </div>
  );
}
