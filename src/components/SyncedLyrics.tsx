import { useEffect, useRef, useState, type RefObject } from "react";
import type { LyricLine } from "@/lib/lyrics";
import { getTime, onTime } from "@/lib/clock";
import { cn } from "@/lib/utils";
import { useLayout } from "@/lib/layout";

const LEAD = 0.25; // start moving slightly early, so a line is in place when it's sung
const ANCHOR = 0.38; // the current line rests this far down the view
const STIFFNESS = 42; // scroll spring: higher is quicker
const MANUAL_SCROLL_MS = 3000; // after the user scrolls, wait this long before following again

/** Last line that has started at `time`, or -1 before the first one. */
function lineAt(lines: LyricLine[], time: number): number {
  let lo = 0;
  let hi = lines.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].time <= time + LEAD) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found;
}

interface Props {
  lines: LyricLine[];
  isPlaying: boolean;
  scrollRef: RefObject<HTMLDivElement>;
  onSeek: (time: number) => void;
}

export default function SyncedLyrics({ lines, isPlaying, scrollRef, onSeek }: Props) {
  const layout = useLayout();
  const [active, setActive] = useState(() => lineAt(lines, getTime()));
  const listRef = useRef<HTMLDivElement>(null);
  const motion = useRef({ velocity: 0, placed: false, manualUntil: 0 });

  // The player reports its position about 4 times a second. A timer fills the gap so lines change on time.
  useEffect(() => {
    let timer = 0;
    const update = () => {
      window.clearTimeout(timer);
      const now = getTime();
      const index = lineAt(lines, now);
      setActive(index);
      const next = lines[index + 1];
      if (!isPlaying || !next) return;
      timer = window.setTimeout(() => setActive(lineAt(lines, next.time)), Math.max(0, next.time - LEAD - now) * 1000);
    };
    update();
    const stop = onTime(update);
    return () => {
      stop();
      window.clearTimeout(timer);
    };
  }, [lines, isPlaying]);

  // Let the user look around without being pulled back.
  useEffect(() => {
    const box = scrollRef.current;
    if (!box) return;
    const pause = () => {
      motion.current.manualUntil = performance.now() + MANUAL_SCROLL_MS;
      motion.current.velocity = 0;
    };
    const events = ["wheel", "touchmove"] as const;
    for (const e of events) box.addEventListener(e, pause, { passive: true });
    return () => {
      for (const e of events) box.removeEventListener(e, pause);
    };
  }, [scrollRef]);

  // Glide to the current line. Velocity carries over, so quick lines blend into one movement.
  useEffect(() => {
    const box = scrollRef.current;
    const line = listRef.current?.children[Math.max(active, 0)] as HTMLElement | undefined;
    if (!box || !line) return;
    const m = motion.current;
    const goal = () => {
      // offsetHeight ignores the line's own scaling, which is still animating
      const top = line.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
      const y = top + line.offsetHeight / 2 - box.clientHeight * ANCHOR;
      return Math.max(0, Math.min(y, box.scrollHeight - box.clientHeight));
    };
    if (!m.placed || document.documentElement.dataset.reducedMotion === "true") {
      m.placed = true;
      box.scrollTop = goal();
      return;
    }
    let y = box.scrollTop;
    let last = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      if (now < m.manualUntil) {
        y = box.scrollTop;
        last = now;
        frame = requestAnimationFrame(step);
        return;
      }
      const dt = Math.min(Math.max(now - last, 0) / 1000, 0.032);
      last = now;
      const distance = goal() - y;
      m.velocity += (distance * STIFFNESS - m.velocity * 2 * Math.sqrt(STIFFNESS)) * dt;
      y += m.velocity * dt;
      if (Math.abs(distance) < 0.5 && Math.abs(m.velocity) < 4) {
        m.velocity = 0;
        box.scrollTop = goal();
        return;
      }
      box.scrollTop = y;
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [active, scrollRef]);

  const seekTo = (time: number) => {
    motion.current.manualUntil = 0;
    onSeek(time);
  };

  return (
    <div ref={listRef} className="pt-10 pb-[60vh]">
      {lines.map((line, i) => (
        <button
          key={`${i}-${line.time}`}
          onClick={() => seekTo(line.time)}
          aria-current={i === active ? "true" : undefined}
          className={cn("vira-lyrics-line", 
            "group block w-full rounded-lg focus:outline-none focus-visible:ring-2",
            layout === "classic"
              ? "text-left py-2 px-2 -mx-2 focus-visible:ring-white/30"
              : "text-center py-1.5 px-2 focus-visible:ring-[color:var(--accent-strong)]",
          )}
        >
          {/* Every line is laid out at full size and scaled down, so a line change never moves the others. */}
          <span
            className={cn("vira-lyrics-words", 
              layout === "classic" && "block origin-left font-bold tracking-[-0.035em] leading-[1.15] text-[30px] md:text-[42px]",
              layout === "studio" && "display block origin-center leading-[1.15] text-[34px] md:text-[48px]",
              layout === "float" && "block origin-center font-bold tracking-[-0.03em] leading-[1.2] text-[30px] md:text-[42px]",
              "transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]",
              i === active
                ? cn("scale-100 opacity-100", layout === "studio" && "italic text-accent", layout === "float" && "text-accent")
                : cn("scale-[0.82] group-hover:opacity-60", "text-primary"),
              i < active && "opacity-35",
              i > active && "opacity-25",
            )}
          >
            {line.text.trim() || "♪"}
          </span>
        </button>
      ))}
    </div>
  );
}
