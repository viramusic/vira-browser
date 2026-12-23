import ArtistLink from "@/components/ArtistLink";
import { useEffect, useRef, useState, type RefObject } from "react";
import { Loader2, Music2 } from "lucide-react";
import type { Track } from "@/types";

interface Props {
  track: Track;
  videoUrl: string;
  audioRef: RefObject<HTMLAudioElement | null>;
  onError: () => void;
  onClose: () => void;
}

/** Shows the picture only. The player's audio element stays in charge, and the picture follows it. */
export default function VideoPanel({ track, videoUrl, audioRef, onError, onClose }: Props) {
  const ref = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let jumpedAt = 0;
    const follow = () => {
      const video = ref.current;
      const audio = audioRef.current;
      if (!video || !audio || video.readyState < 1) return;
      const drift = video.currentTime - audio.currentTime;
      // Jump for seeks and stalls. Small differences are closed by running slightly faster or slower.
      if (Math.abs(drift) > 0.35) {
        // Give a jump time to load before trying again, or a slow connection never catches up.
        if (!video.seeking && performance.now() - jumpedAt > 1000) {
          jumpedAt = performance.now();
          video.currentTime = audio.currentTime;
        }
        video.playbackRate = 1;
      } else {
        video.playbackRate = Math.abs(drift) < 0.04 ? 1 : drift > 0 ? 0.95 : 1.05;
      }
      const moving = !audio.paused && audio.readyState >= 3;
      if (moving && video.paused) void video.play().catch(() => {});
      if (!moving && !video.paused) video.pause();
    };
    const id = window.setInterval(follow, 200);
    return () => window.clearInterval(id);
  }, [audioRef]);

  return (
    <div className="vira-video-screen absolute inset-0 z-20 bg-black overflow-hidden animate-fade-in">
      <video
        ref={ref}
        src={videoUrl}
        muted
        playsInline
        preload="auto"
        onCanPlay={() => setReady(true)}
        onError={onError}
        aria-label={`Music video for ${track.title}`}
        className="w-full h-full object-contain"
      />
      {!ready && <Loader2 size={28} className="absolute left-1/2 top-1/2 -ml-3.5 -mt-3.5 text-white/60 animate-spin" />}
      <div className="absolute top-0 inset-x-0 p-5 flex items-center justify-between gap-4 bg-gradient-to-b from-black/60 to-transparent">
        <div className="min-w-0 text-[14px] text-white truncate">
          <span className="font-medium">{track.title}</span> <span className="text-white/65">· <ArtistLink name={track.artist} /></span>
        </div>
        <button onClick={onClose} className="btn shrink-0 bg-white/15 text-white hover:bg-white/25">
          <Music2 size={15} /> Switch to audio
        </button>
      </div>
    </div>
  );
}
