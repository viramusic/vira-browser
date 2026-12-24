import type { ComponentProps } from "react";
import { ArrowUpToLine, Heart, Pause, Play, Plus, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, X } from "lucide-react";
import ArtistLink from "@/components/ArtistLink";
import { Backdrop } from "@/components/Modal";
import type PlayerBar from "@/components/PlayerBar";
import { DeckProgress } from "@/components/PlayerBar";
import TrackArt from "@/components/TrackArt";
import { cn } from "@/lib/utils";

const REPEAT = { off: "Loop: off", all: "Loop: whole queue", one: "Loop: this song" };

/** The phone's queue: the song's controls, with everything up next under them. Slides up over the page. */
export default function PhoneQueue({ player }: { player: Omit<ComponentProps<typeof PlayerBar>, "variant"> }) {
  const { track, isPlaying, duration, shuffle, repeat, queue, currentIndex, liked, autoplay } = player;
  const upcoming = queue.map((song, index) => ({ song, index })).filter(({ index }) => index > currentIndex);
  const round = "icon-btn w-12 h-12 shrink-0";
  const row = "icon-btn w-10 h-10 shrink-0 text-muted";

  return (
    <Backdrop onClose={player.onToggleQueue} label="Queue" className="items-end">
      <div className="relative w-full h-[88%] flex flex-col bg-modal rounded-t-3xl shadow-dialog overflow-hidden animate-slide-up">
        <div className="shrink-0 px-5 pt-4 pb-3 border-b border-subtle">
          <div className="flex items-center gap-3">
            <TrackArt cover={track?.cover} className="w-14 h-14 rounded-lg shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="text-[16px] font-semibold truncate">{track?.title ?? "Nothing playing"}</div>
              <div className="text-[13px] text-muted truncate mt-0.5">{track && <ArtistLink name={track.artist} />}</div>
            </div>
            <button onClick={player.onToggleLike} disabled={!track} aria-label={liked ? "Unlike" : "Like"} className={cn("icon-btn w-10 h-10 shrink-0", liked ? "text-accent" : "text-muted")}>
              <Heart size={20} fill={liked ? "currentColor" : "none"} />
            </button>
            <button onClick={player.onToggleQueue} aria-label="Close queue" className="icon-btn w-10 h-10 shrink-0">
              <X size={20} />
            </button>
          </div>
          <DeckProgress duration={duration} onSeek={player.onSeek} />
          <div className="mt-1 flex items-center justify-between">
            <button onClick={player.onToggleShuffle} aria-label="Shuffle" aria-pressed={shuffle} className={cn(round, "rounded-full", shuffle ? "text-accent bg-accent-soft" : "text-muted")}>
              <Shuffle size={20} />
            </button>
            <button onClick={player.onPrev} aria-label="Previous" className={round}>
              <SkipBack size={24} fill="currentColor" />
            </button>
            <button onClick={player.onTogglePlay} aria-label={isPlaying ? "Pause" : "Play"} className="btn btn-accent w-14 h-14 px-0 rounded-full shrink-0">
              {isPlaying ? <Pause size={24} fill="currentColor" /> : <Play size={24} fill="currentColor" />}
            </button>
            <button onClick={player.onNext} aria-label="Next" className={round}>
              <SkipForward size={24} fill="currentColor" />
            </button>
            <button onClick={player.onToggleRepeat} aria-label={REPEAT[repeat]} aria-pressed={repeat !== "off"} className={cn(round, "rounded-full", repeat !== "off" ? "text-accent bg-accent-soft" : "text-muted")}>
              {repeat === "one" ? <Repeat1 size={20} /> : <Repeat size={20} />}
            </button>
          </div>
          <p aria-live="polite" className="mt-1 text-center text-[12px] text-muted">
            {shuffle ? "Shuffle on" : "Shuffle off"} · {REPEAT[repeat]}
          </p>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 pt-3 pb-[max(16px,env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between px-2 pb-2">
            <h2 className="text-[15px] font-semibold">Up next {upcoming.length > 0 && <span className="font-normal text-muted">{upcoming.length}</span>}</h2>
            <button onClick={player.onToggleAutoplay} aria-pressed={autoplay} className={cn("btn h-9 text-[13px]", autoplay && "text-accent")}>
              Autoplay {autoplay ? "on" : "off"}
            </button>
          </div>
          {upcoming.length === 0 && <p className="px-4 py-10 text-center text-[14px] text-muted">Nothing up next. Add songs from Search or your Library.</p>}
          {upcoming.map(({ song, index }, at) => {
            const auto = song.queueSource === "recommended";
            return (
              <div key={`${song.id}-${index}`} className="flex items-center rounded-xl">
                <button onClick={() => player.onPlayFromQueue(index)} className="flex items-center gap-3 min-w-0 flex-1 p-2 text-left">
                  <TrackArt cover={song.cover} className="w-11 h-11 rounded-md shrink-0" />
                  <span className="min-w-0">
                    <span className="block text-[14px] font-medium truncate">{song.title}</span>
                    <span className="block text-[12.5px] text-muted truncate mt-0.5">
                      {song.artist}
                      {song.addedBy ? ` · added by ${song.addedBy}` : auto ? " · Autoplay" : ""}
                    </span>
                  </span>
                </button>
                {auto ? (
                  <button onClick={() => player.onPromoteRecommended(index)} aria-label={`Keep ${song.title} in the queue`} className={row}>
                    <Plus size={18} />
                  </button>
                ) : (
                  at > 0 && (
                    <button onClick={() => player.onReorderQueue(index, currentIndex + 1)} aria-label={`Play ${song.title} next`} className={row}>
                      <ArrowUpToLine size={18} />
                    </button>
                  )
                )}
                <button onClick={() => player.onRemoveFromQueue(index)} aria-label={`Remove ${song.title}`} className={row}>
                  <X size={18} />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </Backdrop>
  );
}
