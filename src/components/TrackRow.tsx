import ArtistLink from "@/components/ArtistLink";
import TrackArt from "@/components/TrackArt";
import { Play } from "lucide-react";
import type { Track } from "@/types";
import { cn, formatTime } from "@/lib/utils";
import { useActions } from "@/lib/actions";
import TrackMenu, { openTrackMenu } from "@/components/TrackMenu";

/** Compact row used on Home, in search and on the profile. One click plays. */
export default function TrackRow({ track, onPlay, rank }: { track: Track; onPlay?: () => void; rank?: number }) {
  const { play, currentTrackId } = useActions();
  const active = currentTrackId === track.id;
  return (
    <div onContextMenu={(e) => openTrackMenu(e, track)} className="vira-song group flex items-center gap-1 rounded-xl p-2 hover:bg-hover transition-colors">
      <button type="button" onClick={onPlay ?? (() => play(track, "play"))} className="flex items-center gap-4 min-w-0 flex-1 text-left rounded-lg">
        {rank !== undefined && <span className="wide w-6 -mr-1 shrink-0 text-center text-[15px] font-bold tabular-nums text-muted">{rank}</span>}
        <span className="vira-song-cover relative w-12 h-12 shrink-0 rounded-lg overflow-hidden bg-elevated">
          <TrackArt cover={track.cover} className="w-full h-full" />
          <span className="absolute inset-0 bg-black/40 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
            <Play size={16} fill="currentColor" />
          </span>
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn("vira-song-title block truncate text-[14px] font-medium", active ? "text-accent" : "text-primary")}>{track.title}</span>
          <span className="vira-song-artist block truncate text-[13px] text-muted mt-0.5"><ArtistLink name={track.artist} /></span>
        </span>
        {track.duration > 0 && <span className="vira-song-time text-[12px] text-muted tabular-nums">{formatTime(track.duration)}</span>}
      </button>
      <TrackMenu track={track} />
    </div>
  );
}
