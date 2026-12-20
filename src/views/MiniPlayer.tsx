import { useEffect, useRef, useState } from "react";
import { Heart, Maximize2, Pause, Play, SkipBack, SkipForward, X } from "lucide-react";
import TrackArt from "@/components/TrackArt";
import { connectMini, type MiniCommand, type MiniState } from "@/lib/miniPlayer";
import { showMainWindow } from "@/lib/tauri";
import { applyThemeToDocument } from "@/lib/theme";
import { cn } from "@/lib/utils";

/** The small always-on-top window. It only shows state and sends commands to the main window. */
export default function MiniPlayer() {
  const [state, setState] = useState<MiniState | null>(null);
  const link = useRef<ReturnType<typeof connectMini> | null>(null);
  const send = (c: MiniCommand) => link.current?.send(c);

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

  const track = state?.track ?? null;
  const duration = state?.duration ?? 0;
  const time = Math.min(state?.currentTime ?? 0, duration);
  const button = "shrink-0 inline-flex items-center justify-center rounded-lg text-primary hover:bg-hover transition-colors disabled:opacity-40 disabled:pointer-events-none";
  // The window moves when dragged by an element with this attribute, so text and art let the mouse through.
  return (
    <div className="h-full w-full p-1.5">
      <div
        data-tauri-drag-region
        style={{ opacity: state?.opacity ?? 1 }}
        className="group relative h-full w-full rounded-2xl bg-panel border border-[color:var(--border-strong)] overflow-hidden flex items-center gap-3 px-2.5 pb-3"
      >
        <TrackArt cover={track?.cover} className="w-14 h-14 rounded-lg shrink-0 pointer-events-none" />
        <div data-tauri-drag-region className="min-w-0 flex-1">
          <div className="pointer-events-none text-[13px] font-medium text-primary truncate">{track?.title ?? "Nothing playing"}</div>
          <div className="pointer-events-none text-[12px] text-muted truncate">{track?.artist ?? "Pick a song in Vira"}</div>
          <div className="flex items-center gap-0.5 mt-0.5 -ml-1.5">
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
