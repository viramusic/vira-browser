import { Clock, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Track } from "@/types";
import { cn } from "@/lib/utils";
import { searchOnlineTracks } from "@/lib/musicApi";
import { mockTracks } from "@/lib/mockData";
import { useActions } from "@/lib/actions";
import { Backdrop } from "@/components/Modal";
import { PlaylistArt } from "@/components/CollectionArt";
import TrackRow from "@/components/TrackRow";
import { TrackRowSkeleton } from "@/components/Skeleton";

const FILTERS = ["All", "Songs", "In your library", "Playlists"] as const;
type Filter = (typeof FILTERS)[number];

interface Props {
  recentSearches: string[];
  onRecentSearchesChange: (next: string[]) => void;
  libraryTracks: Track[];
  onClose: () => void;
}

export default function SearchOverlay({ recentSearches, onRecentSearchesChange, libraryTracks, onClose }: Props) {
  const { play, playlists, navigate } = useActions();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("All");
  const [online, setOnline] = useState<{ q: string; tracks: Track[]; error?: string }>({ q: "", tracks: [] });
  const inputRef = useRef<HTMLInputElement>(null);
  const q = query.trim();
  const canSearchOnline = q.length >= 2;

  useEffect(() => inputRef.current?.focus(), []);

  useEffect(() => {
    if (!canSearchOnline) return;
    let cancelled = false;
    const t = window.setTimeout(async () => {
      try {
        const tracks = await searchOnlineTracks(q, 20);
        if (!cancelled) setOnline({ q, tracks });
      } catch (err) {
        if (!cancelled) setOnline({ q, tracks: [], error: err instanceof Error ? err.message : "Search failed" });
      }
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [q, canSearchOnline]);

  const mine = useMemo(() => {
    const needle = q.toLowerCase();
    if (!needle) return [];
    const seen = new Set<string>();
    return [...libraryTracks, ...mockTracks].filter((t) => {
      if (seen.has(t.id) || !`${t.title} ${t.artist} ${t.album}`.toLowerCase().includes(needle)) return false;
      seen.add(t.id);
      return true;
    });
  }, [q, libraryTracks]);
  const lists = q ? playlists.filter((p) => p.name.toLowerCase().includes(q.toLowerCase())) : [];

  const searching = canSearchOnline && online.q !== q;
  const settled = canSearchOnline && !searching;
  const songs = settled ? online.tracks : [];
  const error = settled ? online.error : undefined;
  const show = (f: Filter) => filter === "All" || filter === f;
  const hasResults =
    (show("Songs") && songs.length > 0) || (show("In your library") && mine.length > 0) || (show("Playlists") && lists.length > 0);

  const remember = () => {
    if (q) onRecentSearchesChange([q, ...recentSearches.filter((s) => s.toLowerCase() !== q.toLowerCase())].slice(0, 8));
  };
  const pick = (t: Track) => {
    remember();
    play(t, "play");
  };
  const heading = "px-2 pt-4 pb-1 text-[13px] font-medium text-muted";

  return (
    <Backdrop onClose={onClose} label="Search" blur={false} className="items-start justify-center px-6 pt-[58px] pb-24">
      <div className="vira-search relative w-full max-w-[660px] max-h-full flex flex-col pop animate-scale-in overflow-hidden">
        <div className="relative shrink-0">
          <Search size={18} className="absolute left-5 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") remember();
            }}
            placeholder="Search"
            aria-label="Search songs, artists and playlists"
            className="vira-search-field w-full h-[54px] pl-[52px] pr-12 text-[16px] text-primary placeholder:text-muted"
          />
          {query && (
            <button
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="icon-btn absolute right-3 top-1/2 -translate-y-1/2"
            >
              <X size={16} />
            </button>
          )}
        </div>

        {!q && recentSearches.length > 0 && (
          <div className="px-3 pb-3 overflow-y-auto">
            {recentSearches.map((s) => (
              <div key={s} className="flex items-center rounded-lg hover:bg-hover">
                <button onClick={() => setQuery(s)} className="flex-1 min-w-0 flex items-center gap-3.5 h-10 px-2.5 text-[14px] text-left rounded-lg">
                  <Clock size={16} className="text-muted shrink-0" /> <span className="truncate">{s}</span>
                </button>
                <button
                  aria-label={`Remove ${s} from recent searches`}
                  onClick={() => onRecentSearchesChange(recentSearches.filter((x) => x !== s))}
                  className="icon-btn mr-1"
                >
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>
        )}

        {q && (
          <>
            <div className="vira-search-filters shrink-0 flex gap-2 px-4 pb-2">
              {FILTERS.map((f) => (
                <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)} className={cn("btn", filter === f && "btn-accent")}>
                  {f}
                </button>
              ))}
            </div>
            <div className="vira-search-results flex-1 min-h-0 overflow-y-auto px-2 pb-3">
              {show("Playlists") && lists.length > 0 && (
                <>
                  <h3 className={heading}>Your playlists</h3>
                  {lists.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => {
                        remember();
                        navigate({ view: "collection", id: p.id });
                      }}
                      className="w-full flex items-center gap-4 p-2 rounded-xl hover:bg-hover text-left"
                    >
                      <PlaylistArt cover={p.cover} className="w-12 h-12 rounded-lg shrink-0" />
                      <span className="min-w-0">
                        <span className="block text-[14px] font-medium truncate">{p.name}</span>
                        <span className="block text-[13px] text-muted mt-0.5">{p.trackCount} songs</span>
                      </span>
                    </button>
                  ))}
                </>
              )}
              {show("In your library") && mine.length > 0 && (
                <>
                  <h3 className={heading}>In your library</h3>
                  {mine.slice(0, filter === "All" ? 4 : 100).map((t) => (
                    <TrackRow key={t.id} track={t} onPlay={() => pick(t)} />
                  ))}
                </>
              )}
              {show("Songs") && (
                <>
                  {(searching || songs.length > 0) && <h3 className={heading}>Songs</h3>}
                  {searching
                    ? Array.from({ length: 5 }, (_, i) => <TrackRowSkeleton key={i} index={i} />)
                    : songs.map((t) => <TrackRow key={t.id} track={t} onPlay={() => pick(t)} />)}
                  {error && (
                    <p className="px-2 py-6 text-[13px] text-muted">Online search didn't work ({error}). Check your connection and try again.</p>
                  )}
                </>
              )}
              {!hasResults && !searching && !error && (
                <p className="px-2 py-10 text-center text-[14px] text-muted">No results for “{q}”. Try another spelling or a different filter.</p>
              )}
            </div>
          </>
        )}
      </div>
    </Backdrop>
  );
}
