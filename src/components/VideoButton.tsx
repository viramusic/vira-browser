import { useEffect, useState } from "react";
import { Clapperboard, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export type VideoState = "none" | "available" | "loading" | "on";

const DURATION = 220;

interface Props {
  state: VideoState;
  onToggle: () => void;
  onPrepare: () => void;
  /** Icon size in px. */
  size?: number;
  /** Gap to the next button in the row, collapsed along with this one. */
  gap?: number;
  /** Padding utility; with the icon size it sets the button's width. */
  padding?: string;
  /** Whether the active state gets a tinted background. */
  activeBg?: boolean;
  className?: string;
}

/** The music-video toggle. Slides out of the row when the song has no playable video. */
export default function VideoButton({
  state,
  onToggle,
  onPrepare,
  size = 16,
  gap = 4,
  padding = "p-2",
  activeBg = true,
  className,
}: Props) {
  const visible = state !== "none";
  const [mounted, setMounted] = useState(visible);
  const [shown, setShown] = useState(visible);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      // Paint the collapsed state first so the opening transition has somewhere to go.
      const frame = requestAnimationFrame(() => setShown(true));
      return () => cancelAnimationFrame(frame);
    }
    setShown(false);
    const timer = window.setTimeout(() => setMounted(false), DURATION);
    return () => window.clearTimeout(timer);
  }, [visible]);

  if (!mounted) return null;

  const on = state === "on";
  const label = on ? "Switch to audio" : "Switch to music video";

  return (
    <span
      aria-hidden={!shown}
      className="grid shrink-0 overflow-hidden transition-[grid-template-columns,opacity,margin,transform] ease-out"
      style={{
        gridTemplateColumns: shown ? "1fr" : "0fr",
        marginRight: shown ? 0 : -gap,
        opacity: shown ? 1 : 0,
        transform: shown ? "scale(1)" : "scale(0.7)",
        pointerEvents: shown ? undefined : "none",
        transitionDuration: `${DURATION}ms`,
      }}
    >
      <button
        aria-label={label}
        title={label}
        aria-pressed={on}
        disabled={state === "loading"}
        tabIndex={shown ? undefined : -1}
        onClick={onToggle}
        onMouseEnter={state === "available" ? onPrepare : undefined}
        onFocus={state === "available" ? onPrepare : undefined}
        className={cn(
          padding,
          "rounded-md transition-colors min-w-0",
          on ? "text-accent" : "text-muted hover:text-primary",
          on && activeBg && "bg-accent-soft",
          className,
        )}
      >
        {state === "loading" ? <Loader2 size={size} className="animate-spin" /> : <Clapperboard size={size} />}
      </button>
    </span>
  );
}
