import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
} from "react";
import type { Track } from "@/types";
import { fetchLyrics } from "@/lib/lyrics";
import {
  findVideo,
  getVideoStreams,
  prepareVideo,
  type VideoStreams,
} from "@/lib/video";

export type VideoState = "none" | "available" | "loading" | "on";

interface Options {
  currentTrack: Track | null;
  /** True once the current song's audio has actually started. */
  songStarted: boolean;
  /** Set while following someone else's listening room; videos are off then. */
  roomRoleRef: MutableRefObject<"host" | "guest" | null>;
  queueRef: MutableRefObject<Track[]>;
  currentIndexRef: MutableRefObject<number>;
  onNotice: (message: string) => void;
  onHideLyrics: () => void;
}

/**
 * The current song's music video: looks it up once the song has started, loads its
 * streams on demand, and forgets it when it can't be played.
 */
export function useMusicVideo({
  currentTrack,
  songStarted,
  roomRoleRef,
  queueRef,
  currentIndexRef,
  onNotice,
  onHideLyrics,
}: Options) {
  const [match, setMatch] = useState<{
    trackId: string;
    videoId: string;
  } | null>(null);
  const [streams, setStreams] = useState<
    (VideoStreams & { trackId: string }) | null
  >(null);
  const [loading, setLoading] = useState(false);

  const activeVideo =
    streams && streams.trackId === currentTrack?.id ? streams : null;
  const activeVideoRef = useRef(activeVideo);
  activeVideoRef.current = activeVideo;

  // In order: the song plays first, then its lyrics are looked up, then its music video,
  // so nothing slows down the start of the song.
  useEffect(() => {
    setStreams(null);
    setLoading(false);
    const track = queueRef.current[currentIndexRef.current];
    if (!track || !songStarted || /^local[_-]/.test(track.id)) return;
    let cancelled = false;
    // A short wait first, so skipping through songs doesn't look anything up.
    const id = window.setTimeout(() => {
      void fetchLyrics(track)
        .catch(() => null)
        .then(() => {
          if (cancelled || !(track.provider || track.sourceUrl)) return;
          return findVideo(track).then((videoId) => {
            if (!cancelled && videoId) setMatch({ trackId: track.id, videoId });
          });
        })
        .catch(() => {});
    }, 800);
    return () => {
      cancelled = true;
      window.clearTimeout(id);
    };
  }, [currentTrack?.id, songStarted, queueRef, currentIndexRef]);

  const closeVideo = useCallback(() => setStreams(null), []);

  const videoFailed = () => {
    const trackId = activeVideoRef.current?.trackId;
    setStreams(null);
    // The button slides away: this song's video can't be played.
    if (trackId) setMatch((m) => (m?.trackId === trackId ? null : m));
    onNotice("The video stopped working, so this is the audio.");
  };

  const toggleVideo = async () => {
    if (activeVideo) return closeVideo();
    // A video's timing differs from its song's, so it can't stay in step.
    if (roomRoleRef.current)
      return onNotice("Music videos are off while you listen together.");
    if (!currentTrack || match?.trackId !== currentTrack.id) return;
    const trackId = currentTrack.id;
    setLoading(true);
    try {
      const next = await getVideoStreams(match.videoId, false);
      if (queueRef.current[currentIndexRef.current]?.id !== trackId) return;
      onHideLyrics();
      setStreams({ ...next, trackId });
    } catch (err) {
      // This song's video can't be played, so its button slides away.
      setMatch((m) => (m?.trackId === trackId ? null : m));
      onNotice(
        err instanceof Error
          ? err.message
          : "This video can't be played right now.",
      );
    } finally {
      setLoading(false);
    }
  };

  const prepare = () => {
    if (match) prepareVideo(match.videoId);
  };

  const videoState: VideoState = activeVideo
    ? "on"
    : loading
      ? "loading"
      : currentTrack && match?.trackId === currentTrack.id
        ? "available"
        : "none";

  return {
    activeVideo,
    activeVideoRef,
    videoState,
    toggleVideo,
    prepareVideo: prepare,
    videoFailed,
    closeVideo,
  };
}
