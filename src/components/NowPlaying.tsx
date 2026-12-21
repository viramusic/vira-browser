import ArtistLink from "@/components/ArtistLink";
﻿import {
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  Volume1,
  VolumeX,
  Repeat,
  Repeat1,
  Shuffle,
  ListMusic,
  Heart,
  Mic2,
  X,
  RefreshCw,
  Trash2,
  GripVertical,
  Sparkles,
  Plus,
  PictureInPicture2,
  Clapperboard,
  Loader2,
} from "lucide-react";
import { openTrackMenu } from "@/components/TrackMenu";
import { useTime } from "@/lib/clock";
import TrackArt from "@/components/TrackArt";
import { useMemo, useState } from "react";
import type { Track } from "@/types";
import { clamp, cn, formatTime } from "@/lib/utils";

interface Props {
  track: Track | null;
  isPlaying: boolean;
  duration: number;
  volume: number;
  shuffle: boolean;
  repeat: "off" | "all" | "one";
  showQueue: boolean;
  showLyrics: boolean;
  miniPlayer: boolean;
  video: "none" | "available" | "loading" | "on";
  queue: Track[];
  currentIndex: number;
  liked: boolean;
  smartQueue: boolean;
  autoplay: boolean;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeek: (time: number) => void;
  onVolumeChange: (v: number) => void;
  onToggleShuffle: () => void;
  onToggleRepeat: () => void;
  onToggleQueue: () => void;
  onToggleLyrics: () => void;
  onToggleMiniPlayer: () => void;
  onToggleVideo: () => void;
  onPrepareVideo: () => void;
  onPlayFromQueue: (index: number) => void;
  onToggleLike: () => void;
  onToggleSmartQueue: () => void;
  onToggleAutoplay: () => void;
  onClearRecommendations: () => void;
  onRefreshRecommendations: () => void;
  onRemoveFromQueue: (index: number) => void;
  onReorderQueue: (from: number, to: number) => void;
  onPromoteRecommended: (index: number) => void;
}

/** On its own, so that only this redraws as the song plays. */
function Progress({ duration, onSeek }: { duration: number; onSeek: (time: number) => void }) {
  const time = useTime();
  const pct = duration > 0 ? clamp((time / duration) * 100, 0, 100) : 0;
  return (
    <div className="w-full flex items-center gap-3 group">
      <span className="text-[11px] tabular-nums text-muted w-9 text-right">{formatTime(time)}</span>
      <input
        type="range"
        min={0}
        max={duration || 1}
        step={0.25}
        value={Math.min(time, duration || 1)}
        onChange={(e) => onSeek(Number(e.target.value))}
        className="flex-1"
        style={{ ["--range-pct" as string]: `${pct}%` }}
        aria-label="Seek"
      />
      <span className="text-[11px] tabular-nums text-muted w-9">{formatTime(duration)}</span>
    </div>
  );
}

export default function NowPlaying({
  track,
  isPlaying,
  duration,
  volume,
  shuffle,
  repeat,
  showQueue,
  showLyrics,
  miniPlayer,
  video,
  queue,
  currentIndex,
  liked,
  smartQueue,
  autoplay,
  onTogglePlay,
  onNext,
  onPrev,
  onSeek,
  onVolumeChange,
  onToggleShuffle,
  onToggleRepeat,
  onToggleQueue,
  onToggleLyrics,
  onToggleMiniPlayer,
  onToggleVideo,
  onPrepareVideo,
  onPlayFromQueue,
  onToggleLike,
  onToggleSmartQueue,
  onToggleAutoplay,
  onClearRecommendations,
  onRefreshRecommendations,
  onRemoveFromQueue,
  onReorderQueue,
  onPromoteRecommended,
}: Props) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const effectiveDuration = duration || track?.duration || 0;
  const volumePct = clamp(volume * 100, 0, 100);
  const VolumeIcon = volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  const upcoming = useMemo(
    () => queue.map((t, i) => ({ track: t, index: i })).filter(({ index }) => index > currentIndex),
    [queue, currentIndex],
  );
  const manualUpcoming = upcoming.filter((x) => x.track.queueSource !== "recommended");
  const recommendedUpcoming = upcoming.filter((x) => x.track.queueSource === "recommended");

  const renderQueueRow = (t: Track, index: number, opts: { draggable?: boolean; recommended?: boolean }) => {
    const active = index === currentIndex;
    return (
      <div
        key={`${t.id}-${index}`}
        draggable={!!opts.draggable}
        onContextMenu={(e) => openTrackMenu(e, t, { label: "Remove from queue", run: () => onRemoveFromQueue(index) })}
        onDragStart={() => setDragIndex(index)}
        onDragOver={(e) => { if (opts.draggable) e.preventDefault(); }}
        onDrop={(e) => {
          e.preventDefault();
          if (dragIndex !== null && dragIndex !== index) onReorderQueue(dragIndex, index);
          setDragIndex(null);
        }}
        onDragEnd={() => setDragIndex(null)}
        className={cn(
          "w-full flex items-center gap-2 px-2 py-2 rounded-lg text-left transition-colors group/row",
          active ? "bg-accent-soft" : "hover:bg-hover",
          dragIndex === index && "opacity-50",
        )}
      >
        {opts.draggable ? (
          <span className="text-muted/60 cursor-grab active:cursor-grabbing flex-shrink-0" title="Drag to reorder">
            <GripVertical size={14} />
          </span>
        ) : (
          <span className="w-[14px] flex-shrink-0" />
        )}
        <button onClick={() => onPlayFromQueue(index)} className="flex items-center gap-3 min-w-0 flex-1 text-left">
          <TrackArt cover={t.cover} className="w-9 h-9 rounded-md flex-shrink-0" />
          <div className="min-w-0 flex-1">
            <div className={cn("text-[12px] truncate", active ? "text-accent font-medium" : "text-primary")}>
              {t.title}
            </div>
            <div className="text-[11px] text-muted truncate flex items-center gap-1.5">
              <span className="truncate"><ArtistLink name={t.artist} /></span>
              {opts.recommended && (
                <span className="shrink-0 px-1.5 py-0.5 rounded text-[10px] text-accent bg-accent-soft">Auto</span>
              )}
            </div>
          </div>
        </button>
        <span className="text-[11px] text-muted tabular-nums w-8 text-right flex-shrink-0">{formatTime(t.duration)}</span>
        {opts.recommended && (
          <button
            aria-label="Add to manual queue"
            title="Keep as manual"
            onClick={() => onPromoteRecommended(index)}
            className="p-1.5 rounded text-muted hover:text-primary hover:bg-hover opacity-0 group-hover/row:opacity-100 transition-all"
          >
            <Plus size={13} />
          </button>
        )}
        <button
          aria-label="Remove from queue"
          title="Remove"
          onClick={() => onRemoveFromQueue(index)}
          className="p-1.5 rounded text-muted hover:text-danger hover:bg-hover opacity-0 group-hover/row:opacity-100 transition-all"
        >
          <X size={13} />
        </button>
      </div>
    );
  };

  const iconBtn = (on: boolean) =>
    cn("p-2 rounded-md transition-colors", on ? "text-accent bg-accent-soft" : "text-muted hover:text-primary hover:bg-hover");

  return (
    <aside aria-label="Now playing" className="w-[300px] shrink-0 border-l border-subtle flex flex-col min-h-0">
      <div className="shrink-0 px-5 pt-4 pb-5 flex flex-col items-center">
        <div className="w-full flex items-center justify-between">
          <span className="label">Now playing</span>
          <div className="flex items-center -mr-2">
            {video !== "none" && (
              <button
                aria-label={video === "on" ? "Switch to audio" : "Switch to music video"}
                title={video === "on" ? "Switch to audio" : "Switch to music video"}
                disabled={video === "loading"}
                onClick={onToggleVideo}
                onMouseEnter={video === "available" ? onPrepareVideo : undefined}
                onFocus={video === "available" ? onPrepareVideo : undefined}
                className={iconBtn(video === "on")}
              >
                {video === "loading" ? <Loader2 size={16} className="animate-spin" /> : <Clapperboard size={16} />}
              </button>
            )}
            <button aria-label="Mini player" aria-pressed={miniPlayer} title="Mini player" onClick={onToggleMiniPlayer} className={iconBtn(miniPlayer)}>
              <PictureInPicture2 size={16} />
            </button>
          </div>
        </div>

        {/* The cover as a record: it turns while the song plays. */}
        <div
          onContextMenu={track ? (e) => openTrackMenu(e, track) : undefined}
          className="relative mt-4 w-[176px] h-[176px] rounded-full p-[7px] bg-elevated"
        >
          <div
            className="w-full h-full rounded-full overflow-hidden animate-[spin_24s_linear_infinite]"
            style={{ animationPlayState: isPlaying ? "running" : "paused" }}
          >
            {track ? (
              <TrackArt cover={track.cover} className="w-full h-full" />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-surface text-muted">
                <ListMusic size={22} />
              </div>
            )}
          </div>
          <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-[color:var(--bg-app)] ring-[5px] ring-[color:var(--bg-elevated)]" />
        </div>

        <div className="w-full mt-4 flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <div className="display text-[24px] leading-tight text-primary truncate">{track?.title ?? "Nothing playing"}</div>
            <div className="text-[13px] text-muted truncate">{track ? <ArtistLink photo name={track.artist} /> : "Pick a song to start"}</div>
          </div>
          {track && (
            <button
              aria-label={liked ? "Unlike" : "Like"}
              onClick={onToggleLike}
              className={cn("mt-1 p-1.5 rounded-md transition-colors", liked ? "text-accent" : "text-muted hover:text-primary")}
            >
              <Heart size={17} fill={liked ? "currentColor" : "none"} />
            </button>
          )}
        </div>

        <div className="w-full mt-3">
          <Progress duration={effectiveDuration} onSeek={onSeek} />
        </div>

        <div className="mt-2 flex items-center gap-2">
          <button aria-label="Shuffle" onClick={onToggleShuffle} className={cn("p-2 rounded-md transition-colors", shuffle ? "text-accent" : "text-muted hover:text-primary")}>
            <Shuffle size={15} />
          </button>
          <button aria-label="Previous" onClick={onPrev} className="p-2 rounded-md text-primary/80 hover:text-primary transition-colors">
            <SkipBack size={18} fill="currentColor" />
          </button>
          <button
            aria-label={isPlaying ? "Pause" : "Play"}
            onClick={onTogglePlay}
            className="btn-accent w-12 h-12 rounded-full flex items-center justify-center hover:scale-[1.04] active:scale-[0.98] transition-transform"
          >
            {isPlaying ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" className="ml-0.5" />}
          </button>
          <button aria-label="Next" onClick={onNext} className="p-2 rounded-md text-primary/80 hover:text-primary transition-colors">
            <SkipForward size={18} fill="currentColor" />
          </button>
          <button
            aria-label="Repeat"
            onClick={onToggleRepeat}
            className={cn("p-2 rounded-md transition-colors relative", repeat !== "off" ? "text-accent" : "text-muted hover:text-primary")}
          >
            {repeat === "one" ? <Repeat1 size={15} /> : <Repeat size={15} />}
          </button>
        </div>

        <div className="w-full mt-3 flex items-center gap-1">
          <div className="flex items-center gap-2 flex-1 group pr-2">
            <VolumeIcon size={15} className="text-muted flex-shrink-0" />
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={volume}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              className="w-full"
              style={{ ["--range-pct" as string]: `${volumePct}%` }}
              aria-label="Volume"
            />
          </div>
          <button aria-label="Lyrics" title="Lyrics" onClick={onToggleLyrics} className={iconBtn(showLyrics)}>
            <Mic2 size={16} />
          </button>
          <button aria-label="Queue settings" title="Queue settings" aria-pressed={showQueue} onClick={onToggleQueue} className={iconBtn(showQueue)}>
            <ListMusic size={16} />
          </button>
        </div>
      </div>

      {/* Up next, always in view. The queue button opens the full queue with its settings. */}
      <div className="flex-1 min-h-0 border-t border-subtle flex flex-col">
        <div className="shrink-0 px-5 pt-3 pb-2 flex items-center justify-between gap-2">
          <span className="label">Up next</span>
          {showQueue ? (
            <div className="flex items-center gap-1">
              <button
                onClick={onToggleAutoplay}
                className={cn("px-2 py-1 rounded-md text-[10px] font-medium border transition-colors", autoplay ? "text-accent border-transparent bg-accent-soft" : "text-muted border-subtle hover:text-primary")}
                title="Toggle autoplay"
              >
                Autoplay
              </button>
              <button
                onClick={onToggleSmartQueue}
                className={cn("px-2 py-1 rounded-md text-[10px] font-medium border transition-colors inline-flex items-center gap-1", smartQueue ? "text-accent border-transparent bg-accent-soft" : "text-muted border-subtle hover:text-primary")}
                title="Toggle Smart Queue"
              >
                <Sparkles size={10} /> Smart
              </button>
              <button onClick={onRefreshRecommendations} className="p-1 rounded text-muted hover:text-primary hover:bg-hover" title="Refresh recommendations" aria-label="Refresh recommendations">
                <RefreshCw size={12} />
              </button>
              <button onClick={onClearRecommendations} className="p-1 rounded text-muted hover:text-danger hover:bg-hover" title="Clear recommendations" aria-label="Clear recommendations">
                <Trash2 size={12} />
              </button>
            </div>
          ) : (
            <span className="text-[11px] text-muted tabular-nums">{upcoming.length}</span>
          )}
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto px-3 pb-3">
          {upcoming.length === 0 ? (
            <div className="px-2 py-6 text-center text-[12px] text-muted">
              {smartQueue ? "Smart Queue will add similar songs when needed." : "Nothing queued yet."}
            </div>
          ) : showQueue ? (
            <div className="space-y-3">
              {manualUpcoming.length > 0 && (
                <div className="space-y-0.5">
                  {manualUpcoming.map(({ track: t, index }) => renderQueueRow(t, index, { draggable: true, recommended: false }))}
                </div>
              )}
              {recommendedUpcoming.length > 0 && (
                <div>
                  <div className="px-2 pb-1 text-[11px] text-muted flex items-center gap-1.5">
                    <Sparkles size={10} className="text-accent" /> Recommended
                  </div>
                  <div className="space-y-0.5">
                    {recommendedUpcoming.map(({ track: t, index }) => renderQueueRow(t, index, { draggable: true, recommended: true }))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-0.5">
              {upcoming.map(({ track: t, index }) => renderQueueRow(t, index, {}))}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
