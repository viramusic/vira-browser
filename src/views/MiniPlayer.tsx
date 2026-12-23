import { useEffect, useRef, useState } from "react";
import { Heart, Maximize2, Pause, Play, SkipBack, SkipForward, Volume1, Volume2, VolumeX, X } from "lucide-react";
import TrackArt from "@/components/TrackArt";
import { connectMini, type MiniCommand, type MiniState } from "@/lib/miniPlayer";
import { showMainWindow } from "@/lib/tauri";
import { applyThemeToDocument } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { applyCustomLayout, useCustomLayout } from "@/lib/customLayout";

/** The small always-on-top window. It only shows state and sends commands to the main window. */
export default function MiniPlayer() {
  const [state, setState] = useState<MiniState | null>(null);
  const link = useRef<ReturnType<typeof connectMini> | null>(null);
  const send = (c: MiniCommand) => link.current?.send(c);
  const unmuted = useRef(0.7); // what the speaker button brings the volume back to

  useEffect(() => {
    for (const el of [document.documentElement, document.body]) el.style.background = "transparent";
    link.current = connectMini(setState);
    send({ type: "hello" });
    return () => link.current?.close();
  }, []);

  const theme = state?.theme;
  const accent = state?.accent;
  useEffect(() => {
    if (theme && accent) applyThemeToDocument(theme, accent);
  }, [theme, accent]);

  // The mini player is its own window, so it puts the custom layout on itself.
  const custom = useCustomLayout();
  useEffect(() => applyCustomLayout(custom.on ? custom.css : null, custom.picture), [custom]);

  const track = state?.track ?? null;
  const duration = state?.duration ?? 0;
  const time = Math.min(state?.currentTime ?? 0, duration);
  const volume = state?.volume ?? 1;
  if (volume > 0) unmuted.current = volume;
  const VolumeIcon = volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;
  const button = "shrink-0 inline-flex items-center justify-center rounded-lg text-primary hover:bg-hover transition-colors disabled:opacity-40 disabled:pointer-events-none";
  // The window moves when dragged by an element with this attribute, so text and art let the mouse through.
  return (
    <div className="h-full w-full p-1.5">
      <div
        data-tauri-drag-region
        style={{ opacity: state?.opacity ?? 1 }}
        className="vira-mini group relative h-full w-full rounded-2xl bg-panel border border-[color:var(--border-strong)] overflow-hidden flex items-center gap-3 px-2.5 pb-3"
      >
        <TrackArt cover={track?.cover} className="vira-mini-cover w-14 h-14 rounded-lg shrink-0 pointer-events-none" />
        <div data-tauri-drag-region className="min-w-0 flex-1">
          <div className="vira-mini-title pointer-events-none text-[13px] font-medium text-primary truncate">{track?.title ?? "Nothing playing"}</div>
          <div className="vira-mini-artist pointer-events-none text-[12px] text-muted truncate">{track?.artist ?? "Pick a song in Vira"}</div>
          <div className="vira-mini-controls flex items-center gap-0.5 mt-0.5 -ml-1.5">
            <button aria-label="Previous" disabled={!track} onClick={() => send({ type: "prev" })} className={cn(button, "w-7 h-7")}>
              <SkipBack size={14} fill="currentColor" />
            </button>
            <button aria-label={state?.isPlaying ? "Pause" : "Play"} disabled={!track} onClick={() => send({ type: "toggle" })} className={cn(button, "w-7 h-7")}>
              {state?.isPlaying ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
            </button>
            <button aria-label="Next" disabled={!track} onClick={() => send({ type: "next" })} className={cn(button, "w-7 h-7")}>
              <SkipForward size={14} fill="currentColor" />
            </button>
            <button
              aria-label={state?.liked ? "Unlike" : "Like"}
              disabled={!track}
              onClick={() => send({ type: "like" })}
              className={cn(button, "w-7 h-7", state?.liked && "text-accent")}
            >
              <Heart size={14} fill={state?.liked ? "currentColor" : "none"} />
            </button>
            <button
              aria-label={volume === 0 ? "Unmute" : "Mute"}
              title={volume === 0 ? "Unmute" : "Mute"}
              disabled={!state}
              onClick={() => send({ type: "volume", volume: volume === 0 ? unmuted.current : 0 })}
              className={cn(button, "w-7 h-7 ml-1")}
            >
              <VolumeIcon size={14} />
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={volume}
              disabled={!state}
              onChange={(e) => send({ type: "volume", volume: Number(e.target.value) })}
              onWheel={(e) => send({ type: "volume", volume: Math.min(1, Math.max(0, Math.round((volume + (e.deltaY < 0 ? 0.05 : -0.05)) * 100) / 100)) })}
              aria-label="Volume"
              aria-valuetext={`${Math.round(volume * 100)}%`}
              title={`Volume ${Math.round(volume * 100)}%`}
              className="min-w-0 flex-1 max-w-[72px] mr-1"
              style={{ ["--range-pct" as string]: `${volume * 100}%`, height: 12, margin: 0 }}
            />
          </div>
        </div>
        <div className="self-start pt-2 flex flex-col">
          <button aria-label="Close mini player" title="Close" onClick={() => send({ type: "close" })} className={cn(button, "w-6 h-6 text-muted")}>
            <X size={13} />
          </button>
          <button aria-label="Open Vira" title="Open Vira" onClick={() => void showMainWindow()} className={cn(button, "w-6 h-6 text-muted")}>
            <Maximize2 size={12} />
          </button>
        </div>
        {track && duration > 0 && (
          <input
            type="range"
            min={0}
            max={duration}
            step={0.5}
            value={time}
            onChange={(e) => send({ type: "seek", time: Number(e.target.value) })}
            aria-label="Seek"
            className="absolute left-3 right-3 bottom-0 w-auto"
            style={{ ["--range-pct" as string]: `${(time / duration) * 100}%`, width: "calc(100% - 24px)", height: 12, margin: 0 }}
          />
        )}
      </div>
    </div>
  );
}
