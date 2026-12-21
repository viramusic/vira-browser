import ArtistLink from "@/components/ArtistLink";
import { useEffect, useRef, useState } from "react";
import { X, Music2, Loader2 } from "lucide-react";
import type { Track } from "@/types";
import { fetchLyrics, type LyricsResult } from "@/lib/lyrics";
import SyncedLyrics from "@/components/SyncedLyrics";
import TrackArt from "@/components/TrackArt";
import { clamp, cn, formatTime, smallCover } from "@/lib/utils";
import { useTime } from "@/lib/clock";
import { useLayout } from "@/lib/layout";

interface Props {
  track: Track | null;
  isPlaying: boolean;
  onSeek: (time: number) => void;
  onClose: () => void;
}

type LoadState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; data: LyricsResult | null };

export default function LyricsPanel({ track, isPlaying, onSeek, onClose }: Props) {
  const layout = useLayout();
  // Classic draws light text on a dark backdrop; the other layouts follow the theme.
  const dark = layout === "classic";
  const [state, setState] = useState<LoadState>({ status: "idle" });
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!track) {
      setState({ status: "idle" });
      return;
    }
    let cancelled = false;
    setState({ status: "loading" });
    fetchLyrics(track)
      .then((data) => {
        if (!cancelled) setState({ status: "ready", data });
      })
      .catch((err: unknown) => {
        if (!cancelled) setState({ status: "error", message: err instanceof Error ? err.message : "Failed to load lyrics" });
      });
    return () => {
      cancelled = true;
    };
  }, [track?.id, track?.title, track?.artist, track?.album, track?.duration]);

  const synced = state.status === "ready" ? state.data?.syncedLyrics ?? null : null;
  const plain = state.status === "ready" ? state.data?.plainLyrics ?? null : null;
  const instrumental = state.status === "ready" ? state.data?.instrumental ?? false : false;

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [track?.id]);

  const strong = dark ? "text-white/85" : "text-primary";
  const soft = dark ? "text-white/40" : "text-muted";
  const chip = dark ? "bg-white/[0.06] border border-white/[0.08]" : "bg-surface border border-subtle";
  const big = layout === "studio" ? "display text-[34px] md:text-[44px]" : "text-[26px] md:text-[34px] font-semibold tracking-[-0.02em]";

  return (
    <div className="absolute inset-0 z-20 overflow-hidden animate-fade-in">
      {/* Background */}
      {layout === "classic" && (
        <div className="absolute inset-0 bg-[#0a0a0c]">
          {track?.cover && <SoftCover url={smallCover(track.cover)} />}
          <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/40 to-[#0a0a0c]/95" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.06),transparent_60%)]" />
        </div>
      )}
      {layout === "studio" && (
        <div className="absolute inset-0 bg-panel">
          {track?.cover && <div className="absolute inset-0 opacity-50"><SoftCover url={smallCover(track.cover)} /></div>}
          <div className="absolute inset-0" style={{ background: "linear-gradient(90deg, color-mix(in srgb, var(--bg-panel) 35%, transparent), color-mix(in srgb, var(--bg-panel) 85%, transparent) 60%)" }} />
        </div>
      )}
      {layout === "float" && (
        <div className="absolute inset-0 bg-app">
          <div
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(60% 45% at 50% 0%, color-mix(in srgb, var(--accent-strong) 26%, transparent), transparent), radial-gradient(50% 40% at 50% 100%, color-mix(in srgb, var(--accent) 14%, transparent), transparent)",
            }}
          />
        </div>
      )}

      <div className={cn("relative z-10 h-full flex", layout === "studio" ? "flex-row" : "flex-col")}>
        {/* Header */}
        {layout === "classic" && (
          <div className="flex items-center justify-between px-8 pt-6 pb-2 shrink-0">
            <div className="min-w-0">
              <p className="text-[11px] uppercase tracking-[0.18em] text-white/45 font-medium">Lyrics</p>
              <div className="mt-1 text-[14px] text-white/80 truncate">
                {track ? (
                  <>
                    <span className="font-medium text-white">{track.title}</span>
                    <span className="text-white/40 mx-2">·</span>
                    <span className="text-white/65"><ArtistLink name={track.artist} /></span>
                  </>
                ) : (
                  "No track playing"
                )}
              </div>
            </div>
            <button
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.08] text-white/80 flex items-center justify-center transition-colors"
              aria-label="Close lyrics"
            >
              <X size={16} />
            </button>
          </div>
        )}
        {layout === "studio" && (
          <div className="relative w-[42%] max-w-[520px] shrink-0 flex flex-col items-center justify-center px-10 py-8">
            <button onClick={onClose} className="icon-btn absolute left-5 top-5" aria-label="Close lyrics">
              <X size={16} />
            </button>
            {track ? (
              <div className="w-full max-w-[340px]">
                <TrackArt cover={track.cover} className="w-full aspect-square rounded-2xl shadow-[0_20px_60px_rgba(0,0,0,0.35)]" />
                <div className="mt-6 text-[20px] font-bold tracking-[-0.02em] text-primary truncate">{track.title}</div>
                <div className="text-[15px] text-muted truncate"><ArtistLink name={track.artist} /></div>
                <StudioProgress duration={track.duration} onSeek={onSeek} />
              </div>
            ) : (
              <span className="text-[13px] text-muted">No track playing</span>
            )}
          </div>
        )}
        {layout === "float" && (
          <div className="relative flex flex-col items-center pt-6 pb-1 shrink-0">
            <button onClick={onClose} className="icon-btn rounded-full absolute right-5 top-5" aria-label="Close lyrics">
              <X size={16} />
            </button>
            {track ? (
              <>
                <TrackArt cover={track.cover} className="w-14 h-14 rounded-2xl shadow-soft" />
                <div className="mt-3 text-[15px] font-semibold text-primary max-w-[60%] truncate">{track.title}</div>
                <div className="text-[12px] text-muted max-w-[60%] truncate"><ArtistLink name={track.artist} /></div>
              </>
            ) : (
              <div className="text-[13px] text-muted">No track playing</div>
            )}
          </div>
        )}

        {/* Content */}
        <div
          ref={scrollRef}
          className="flex-1 min-h-0 min-w-0 overflow-y-auto no-scrollbar px-8 md:px-16 lg:px-24 py-10"
          style={{ maskImage: "linear-gradient(transparent, #000 10%, #000 82%, transparent)" }}
        >
          <div className={cn("mx-auto", layout === "classic" ? "max-w-[980px]" : "max-w-[760px]")}>
            {!track && <EmptyLyrics message="Play a song to see lyrics." dark={dark} big={big} />}

            {track && state.status === "loading" && (
              <div className="py-24 flex flex-col items-center justify-center text-center">
                <Loader2 size={28} className={cn("animate-spin mb-4", dark ? "text-white/50" : "text-muted")} />
                <p className={cn("text-[18px] font-medium", dark ? "text-white/70" : "text-primary")}>Loading lyrics…</p>
                <p className={cn("text-[13px] mt-2", dark ? "text-white/35" : "text-muted")}>Fetching lyrics?</p>
              </div>
            )}

            {track && state.status === "error" && (
              <EmptyLyrics message="Couldn't load lyrics right now." sub="Check your connection and try again." dark={dark} big={big} />
            )}

            {track && state.status === "ready" && instrumental && (
              <div className="py-24 flex flex-col items-center justify-center text-center">
                <div className={cn("w-16 h-16 rounded-full flex items-center justify-center mb-5", chip)}>
                  <Music2 size={28} className={dark ? "text-white/60" : "text-muted"} />
                </div>
                <p className={cn(big, strong)}>Instrumental</p>
                <p className={cn("text-[14px] mt-3", soft)}>This track has no lyrics.</p>
              </div>
            )}

            {track && state.status === "ready" && !instrumental && synced && synced.length > 0 && (
              <div>
                <SyncedLyrics key={track.id} lines={synced} isPlaying={isPlaying} scrollRef={scrollRef} onSeek={onSeek} />
                {state.data?.source === "lrc.red" && (
                  <p className="text-[11px] text-muted/70 text-center pb-8 -mt-16 relative z-10">Lyrics from <a href="https://lrc.red" target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-primary">lrc.red</a></p>
                )}
              </div>
            )}

            {track && state.status === "ready" && !instrumental && (!synced || synced.length === 0) && plain && (
              <div className="py-8 pb-32">
                <div className={cn("mb-6 inline-flex items-center px-3 py-1.5 rounded-full text-[11px]", chip, dark ? "text-white/55" : "text-muted")}>
                  Unsynced lyrics
                </div>
                <div className="space-y-3">
                  {plain.split(/\r?\n/).map((line, i) => (
                    <p
                      key={i}
                      className={cn(
                        layout === "studio"
                          ? "display text-center text-[28px] md:text-[38px] leading-[1.25]"
                          : "text-[24px] md:text-[34px] font-semibold tracking-[-0.02em] leading-[1.3]",
                        layout === "float" && "text-center",
                        line.trim() === "" ? "h-4" : dark ? "text-white/75" : "text-primary",
                      )}
                    >
                      {line}
                    </p>
                  ))}
                </div>
              </div>
            )}

            {track && state.status === "ready" && !instrumental && (!synced || synced.length === 0) && !plain && (
              <EmptyLyrics message="No lyrics found for this track." sub="lrc.red and LRCLIB don't have lyrics for this song yet." dark={dark} big={big} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * The cover as a soft backdrop. Blurred once at a tiny size and stretched, because a CSS blur
 * this large is redone for every frame the lyrics move.
 */
/** Seek bar under the cover in the Studio lyrics view. */
function StudioProgress({ duration, onSeek }: { duration: number; onSeek: (time: number) => void }) {
  const time = useTime();
  const pct = duration > 0 ? clamp((time / duration) * 100, 0, 100) : 0;
  return (
    <div className="mt-5">
      <input
        type="range"
        min={0}
        max={duration || 1}
        step={0.25}
        value={Math.min(time, duration || 1)}
        onChange={(e) => onSeek(Number(e.target.value))}
        className="w-full"
        style={{ ["--range-pct" as string]: `${pct}%` }}
        aria-label="Seek"
      />
      <div className="mt-1 flex justify-between text-[11px] tabular-nums text-muted">
        <span>{formatTime(time)}</span>
        <span>-{formatTime(Math.max(0, duration - time))}</span>
      </div>
    </div>
  );
}

function SoftCover({ url }: { url: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, 64, 36);
      ctx.filter = "blur(5px) saturate(1.5)";
      const height = (64 * img.height) / img.width;
      ctx.drawImage(img, -8, (36 - height) / 2 - 8, 80, height + 16);
    };
    img.src = url;
    return () => {
      img.onload = null;
    };
  }, [url]);
  return <canvas ref={ref} width={64} height={36} aria-hidden="true" className="absolute inset-0 w-full h-full opacity-30" />;
}

function EmptyLyrics({ message, sub, dark, big }: { message: string; sub?: string; dark: boolean; big: string }) {
  return (
    <div className="py-24 flex flex-col items-center justify-center text-center">
      <div className={cn("w-16 h-16 rounded-full flex items-center justify-center mb-5", dark ? "bg-white/[0.06] border border-white/[0.08]" : "bg-surface border border-subtle")}>
        <Music2 size={28} className={dark ? "text-white/55" : "text-muted"} />
      </div>
      <p className={cn(big, dark ? "text-white/80" : "text-primary")}>{message}</p>
      {sub && <p className={cn("text-[14px] mt-3 max-w-md", dark ? "text-white/40" : "text-muted")}>{sub}</p>}
    </div>
  );
}
