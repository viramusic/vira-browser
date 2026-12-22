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
  Users,
} from "lucide-react";
import { openTrackMenu } from "@/components/TrackMenu";
import { useTime } from "@/lib/clock";
import TrackArt from "@/components/TrackArt";
import WindowControls from "@/components/WindowControls";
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
  /** People in the listening room, or 0 when not in one. */
  listeners: number;
  onListenTogether: () => void;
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
  /** "float" draws it as a rounded bar hovering over the page. */
  variant?: "bar" | "float" | "lcd";
}

/** Friends, with how many are in the room. */
export const ListenIcon = ({ size, count }: { size: number; count: number }) => (
  <span className="inline-flex items-center gap-1">
    <Users size={size} />
    {count > 0 && <span className="text-[11px] font-semibold tabular-nums leading-none">{count}</span>}
  </span>
);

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

/** Thin progress line along the bottom of the Studio "LCD"; times show on hover. */
function LcdProgress({ duration, onSeek }: { duration: number; onSeek: (time: number) => void }) {
  const time = useTime();
  const pct = duration > 0 ? clamp((time / duration) * 100, 0, 100) : 0;
  return (
    <>
      <span className="absolute left-2 top-1 text-[10px] tabular-nums text-muted opacity-0 group-hover/lcd:opacity-100 transition-opacity">{formatTime(time)}</span>
      <span className="absolute right-2 top-1 text-[10px] tabular-nums text-muted opacity-0 group-hover/lcd:opacity-100 transition-opacity">-{formatTime(Math.max(0, duration - time))}</span>
      <div className="absolute inset-x-0 bottom-0 h-[3px] bg-[color:var(--border-subtle)]">
        <div className="h-full bg-accent rounded-r-full" style={{ width: `${pct}%` }} />
      </div>
      <input
        type="range"
        min={0}
        max={duration || 1}
        step={0.25}
        value={Math.min(time, duration || 1)}
        onChange={(e) => onSeek(Number(e.target.value))}
        aria-label="Seek"
        className="lcd-seek absolute inset-x-0 bottom-0 h-[6px] w-full opacity-0 cursor-pointer"
      />
    </>
  );
}

export default function PlayerBar({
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
  listeners,
  onListenTogether,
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
  variant = "bar",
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
              {t.addedBy && <span className="shrink-0 max-w-[120px] truncate">· added by {t.addedBy}</span>}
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

  const queuePanel = (pos: string) =>
    showQueue && (
<div className={cn("pop absolute right-0 w-[400px]  max-h-[520px] overflow-hidden animate-scale-in z-30", pos)}>
          <div className="px-4 py-3 border-b border-subtle flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-primary">Queue</div>
              <div className="text-[11px] text-muted mt-0.5">
                {queue.length} tracks{upcoming.length > 0 ? ` · ${upcoming.length} up next` : ""}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={onToggleAutoplay}
                className={cn(
                  "px-2.5 py-1.5 rounded-md text-[10px] font-medium border transition-colors",
                  autoplay ? "text-accent border-transparent bg-accent-soft" : "text-muted border-subtle hover:text-primary"
                )}
                title="Toggle autoplay"
              >
                Autoplay
              </button>
              <button
                onClick={onToggleSmartQueue}
                className={cn(
                  "px-2.5 py-1.5 rounded-md text-[10px] font-medium border transition-colors inline-flex items-center gap-1",
                  smartQueue ? "text-accent border-transparent bg-accent-soft" : "text-muted border-subtle hover:text-primary"
                )}
                title="Toggle Smart Queue"
              >
                <Sparkles size={11} /> Smart
              </button>
            </div>
          </div>

          <div className="overflow-y-auto max-h-[430px] p-2 space-y-3">
            {track && (
              <div>
                <div className="px-2 pb-1.5 text-[12px] text-muted font-medium">Currently playing</div>
                <div className="flex items-center gap-3 px-2 py-2 rounded-lg bg-accent-soft">
                  <TrackArt cover={track.cover} className="w-10 h-10 rounded-md flex-shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="text-[12px] text-accent font-medium truncate">{track.title}</div>
                    <div className="text-[11px] text-muted truncate"><ArtistLink photo name={track.artist} /></div>
                  </div>
                  <span className="text-[11px] text-muted tabular-nums">{formatTime(effectiveDuration)}</span>
                </div>
              </div>
            )}

            <div>
              <div className="px-2 pb-1.5 flex items-center justify-between gap-2">
                <div className="text-[12px] text-muted font-medium">Up next</div>
                <div className="text-[10px] text-muted">{manualUpcoming.length}</div>
              </div>
              {manualUpcoming.length === 0 ? (
                <div className="px-3 py-4 text-center text-[12px] text-muted rounded-lg bg-surface">
                  No manually queued songs.
                </div>
              ) : (
                <div className="space-y-0.5">
                  {manualUpcoming.map(({ track: t, index }) => renderQueueRow(t, index, { draggable: true, recommended: false }))}
                </div>
              )}
            </div>

            <div>
              <div className="px-2 pb-1.5 flex items-center justify-between gap-2">
                <div className="text-[12px] text-muted font-medium flex items-center gap-1.5">
                  <Sparkles size={11} className="text-accent" /> Recommended next
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={onRefreshRecommendations}
                    className="p-1.5 rounded text-muted hover:text-primary hover:bg-hover"
                    title="Refresh recommendations"
                    aria-label="Refresh recommendations"
                  >
                    <RefreshCw size={13} />
                  </button>
                  <button
                    onClick={onClearRecommendations}
                    className="p-1.5 rounded text-muted hover:text-danger hover:bg-hover"
                    title="Clear recommendations"
                    aria-label="Clear recommendations"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
              {recommendedUpcoming.length === 0 ? (
                <div className="px-3 py-4 text-center text-[12px] text-muted rounded-lg bg-surface">
                  {smartQueue ? "Smart Queue will add similar songs when needed." : "Smart Queue is off."}
                </div>
              ) : (
                <div className="space-y-0.5">
                  {recommendedUpcoming.map(({ track: t, index }) => renderQueueRow(t, index, { draggable: true, recommended: true }))}
                </div>
              )}
            </div>

            {queue.length === 0 && (
              <div className="px-3 py-8 text-center text-sm text-muted">Queue is empty.</div>
            )}
          </div>
        </div>
    );

  const float = variant === "float";
  if (variant === "lcd") {
    const iconBtn = (label: string, on: boolean, click: () => void, icon: React.ReactNode) => (
      <button
        aria-label={label}
        title={label}
        aria-pressed={on}
        onClick={click}
        className={cn("p-1.5 rounded-md transition-colors", on ? "text-accent" : "text-muted hover:text-primary")}
      >
        {icon}
      </button>
    );
    return (
      <header data-tauri-drag-region className="shrink-0 h-[62px] flex items-center gap-4 px-4 border-b border-subtle relative z-20">
        {/* A soft glow from the current cover, so the bar takes on the song's colours. */}
        {track && (
          <div aria-hidden="true" className="absolute inset-0 overflow-hidden pointer-events-none">
            <TrackArt cover={track.cover} className="absolute left-1/2 top-1/2 w-[70%] h-[400%] -translate-x-1/2 -translate-y-1/2 blur-3xl opacity-[0.22] saturate-150" />
          </div>
        )}
        {/* Left: transport */}
        <div className="relative flex items-center gap-1 w-[220px] shrink-0">
          {iconBtn("Shuffle", shuffle, onToggleShuffle, <Shuffle size={15} />)}
          <button aria-label="Previous" onClick={onPrev} className="p-1.5 text-primary/80 hover:text-primary">
            <SkipBack size={20} fill="currentColor" />
          </button>
          <button aria-label={isPlaying ? "Pause" : "Play"} onClick={onTogglePlay} className="p-1.5 text-primary hover:scale-105 transition-transform">
            {isPlaying ? <Pause size={26} fill="currentColor" strokeWidth={0} /> : <Play size={26} fill="currentColor" strokeWidth={0} />}
          </button>
          <button aria-label="Next" onClick={onNext} className="p-1.5 text-primary/80 hover:text-primary">
            <SkipForward size={20} fill="currentColor" />
          </button>
          {iconBtn("Repeat", repeat !== "off", onToggleRepeat, repeat === "one" ? <Repeat1 size={15} /> : <Repeat size={15} />)}
        </div>

        {/* Center: the "LCD" now playing panel */}
        <div className="relative flex-1 min-w-0 flex justify-center">
          <div
            onContextMenu={track ? (e) => openTrackMenu(e, track) : undefined}
            className="relative w-full max-w-[560px] h-[46px] rounded-xl backdrop-blur-xl border border-subtle shadow-[0_4px_16px_rgba(0,0,0,0.08)] flex items-stretch overflow-hidden"
            style={{ background: "color-mix(in srgb, var(--bg-surface) 80%, transparent)" }}
          >
            <button aria-label="Open lyrics and song info" onClick={onToggleLyrics} className="w-[46px] h-[46px] shrink-0 bg-elevated rounded-l-xl overflow-hidden">
              {track ? (
                <TrackArt cover={track.cover} className="w-full h-full" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-muted"><ListMusic size={16} /></div>
              )}
            </button>
            <div onClick={(e) => { if (!(e.target as HTMLElement).closest("a,button,input,[role=link]")) onToggleLyrics(); }} className="flex-1 min-w-0 flex flex-col justify-center px-3 relative group/lcd cursor-pointer">
              <div className="text-[12px] font-medium text-primary truncate text-center leading-tight">{track?.title ?? "Vira"}</div>
              <div className="text-[11px] text-muted truncate text-center leading-tight">
                {track ? <ArtistLink name={track.artist} /> : "Pick a song to start listening"}
              </div>
              {track && <LcdProgress duration={effectiveDuration} onSeek={onSeek} />}
            </div>
            {track && (
              <button
                aria-label={liked ? "Unlike" : "Like"}
                onClick={onToggleLike}
                className={cn("px-2.5 shrink-0 transition-colors", liked ? "text-accent" : "text-muted hover:text-primary")}
              >
                <Heart size={14} fill={liked ? "currentColor" : "none"} />
              </button>
            )}
          </div>
        </div>

        {/* Right: extras + volume */}
        <div className="relative flex items-center justify-end gap-1 w-[280px] shrink-0">
          {video !== "none" &&
            iconBtn(
              video === "on" ? "Switch to audio" : "Switch to music video",
              video === "on",
              video === "loading" ? () => {} : onToggleVideo,
              video === "loading" ? <Loader2 size={16} className="animate-spin" /> : <Clapperboard size={16} />,
            )}
          {iconBtn("Listen together", listeners > 0, onListenTogether, <ListenIcon size={16} count={listeners} />)}
          {iconBtn("Mini player", miniPlayer, onToggleMiniPlayer, <PictureInPicture2 size={16} />)}
          {iconBtn("Lyrics", showLyrics, onToggleLyrics, <Mic2 size={16} />)}
          {iconBtn("Queue", showQueue, onToggleQueue, <ListMusic size={16} />)}
          <div className="flex items-center gap-2 w-28 ml-1">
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
        </div>
        <WindowControls />
        {queuePanel("top-[58px] right-3")}
      </header>
    );
  }

  return (
    <footer
      className={cn(
        float ? "absolute z-30 bottom-4 left-1/2 -translate-x-1/2 w-[min(1040px,calc(100%-32px))]" : "shrink-0 pr-2 relative",
      )}
    >
      <div
        className={cn(
          "flex items-center gap-4 relative",
          float ? "h-[68px] px-3 rounded-2xl border border-subtle shadow-dialog backdrop-blur-xl" : "h-[76px] px-2",
        )}
        style={float ? { background: "color-mix(in srgb, var(--bg-modal) 88%, transparent)" } : undefined}
      >
      {/* Left: track info */}
      <div onContextMenu={track ? (e) => openTrackMenu(e, track) : undefined} className="w-[30%] min-w-0 flex items-center gap-3">
        <div className={cn("bg-elevated overflow-hidden flex-shrink-0", float ? "w-11 h-11 rounded-xl" : "w-12 h-12 rounded-lg")}>
          {track ? (
            <TrackArt cover={track.cover} className="w-full h-full" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-muted">
              <ListMusic size={18} />
            </div>
          )}
        </div>
        <div className="min-w-0">
          <div className="text-[13px] font-medium text-primary truncate">
            {track?.title ?? "Nothing playing"}
          </div>
          <div className="text-[12px] text-muted truncate mt-0.5">
            {track ? <ArtistLink photo name={track.artist} /> : "Pick a track to start listening"}
          </div>
        </div>
        {track && (
          <button
            aria-label={liked ? "Unlike" : "Like"}
            onClick={onToggleLike}
            className={cn(
              "ml-1 p-2 rounded-md transition-colors",
              liked ? "text-accent" : "text-muted hover:text-primary",
            )}
          >
            <Heart size={16} fill={liked ? "currentColor" : "none"} />
          </button>
        )}
      </div>

      {/* Center: controls + progress */}
      <div className={cn("flex-1 min-w-0 flex flex-col items-center justify-center max-w-[640px]", float ? "gap-1" : "gap-2")}>
        <div className="flex items-center gap-3">
          <button
            aria-label="Shuffle"
            onClick={onToggleShuffle}
            className={cn(
              "p-2 rounded-md transition-colors",
              shuffle ? "text-accent" : "text-muted hover:text-primary",
            )}
          >
            <Shuffle size={16} />
          </button>
          <button
            aria-label="Previous"
            onClick={onPrev}
            className="p-2 rounded-md text-muted hover:text-primary transition-colors"
          >
            <SkipBack size={18} fill="currentColor" />
          </button>
          <button
            aria-label={isPlaying ? "Pause" : "Play"}
            onClick={onTogglePlay}
            className="btn-accent w-9 h-9 rounded-full flex items-center justify-center hover:scale-[1.04] active:scale-[0.98] transition-transform"
          >
            {isPlaying ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" className="ml-0.5" />}
          </button>
          <button
            aria-label="Next"
            onClick={onNext}
            className="p-2 rounded-md text-muted hover:text-primary transition-colors"
          >
            <SkipForward size={18} fill="currentColor" />
          </button>
          <button
            aria-label="Repeat"
            onClick={onToggleRepeat}
            className={cn(
              "p-2 rounded-md transition-colors relative",
              repeat !== "off" ? "text-accent" : "text-muted hover:text-primary",
            )}
          >
            {repeat === "one" ? <Repeat1 size={16} /> : <Repeat size={16} />}
            {repeat !== "off" && <span className="absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-accent" />}
          </button>
        </div>

        <Progress duration={effectiveDuration} onSeek={onSeek} />
      </div>

      {/* Right: volume + queue */}
      <div className="w-[30%] min-w-0 flex items-center justify-end gap-2">
        {video !== "none" && (
          <button
            aria-label={video === "on" ? "Switch to audio" : "Switch to music video"}
            title={video === "on" ? "Switch to audio" : "Switch to music video"}
            disabled={video === "loading"}
            onClick={onToggleVideo}
            onMouseEnter={video === "available" ? onPrepareVideo : undefined}
            onFocus={video === "available" ? onPrepareVideo : undefined}
            className={cn(
              "p-2 rounded-md transition-colors",
              video === "on" ? "text-accent bg-accent-soft" : "text-muted hover:text-primary",
            )}
          >
            {video === "loading" ? <Loader2 size={18} className="animate-spin" /> : <Clapperboard size={18} />}
          </button>
        )}
        <button
          aria-label="Listen together"
          aria-pressed={listeners > 0}
          onClick={onListenTogether}
          className={cn(
            "p-2 rounded-md transition-colors",
            listeners > 0 ? "text-accent bg-accent-soft" : "text-muted hover:text-primary",
          )}
          title="Listen together"
        >
          <ListenIcon size={18} count={listeners} />
        </button>
        <button
          aria-label="Mini player"
          aria-pressed={miniPlayer}
          onClick={onToggleMiniPlayer}
          className={cn(
            "p-2 rounded-md transition-colors",
            miniPlayer ? "text-accent bg-accent-soft" : "text-muted hover:text-primary",
          )}
          title="Mini player"
        >
          <PictureInPicture2 size={18} />
        </button>
        <button
          aria-label="Lyrics"
          onClick={onToggleLyrics}
          className={cn(
            "p-2 rounded-md transition-colors",
            showLyrics ? "text-accent bg-accent-soft" : "text-muted hover:text-primary",
          )}
          title="Lyrics"
        >
          <Mic2 size={18} />
        </button>
        <button
          aria-label="Queue"
          onClick={onToggleQueue}
          className={cn(
            "p-2 rounded-md transition-colors",
            showQueue ? "text-accent bg-accent-soft" : "text-muted hover:text-primary",
          )}
        >
          <ListMusic size={18} />
        </button>
        <div className="flex items-center gap-2 w-36 group">
          <VolumeIcon size={16} className="text-muted flex-shrink-0" />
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
      </div>

      {queuePanel("bottom-[84px]")}
      </div>
    </footer>
  );
}
