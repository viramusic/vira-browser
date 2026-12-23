import { useCallback, useEffect, useRef, useState } from "react";
import type { Track } from "@/types";
import { apiFetch } from "@/lib/viraApi";
import { isTauri } from "@/lib/utils";
import { liveEvents } from "@/lib/live";

/** What another of the person's devices is playing. */
export type RemotePlayback = { deviceName: string; track: Track; position: number; updatedAt: number };

type NowPlaying = { deviceId: string; deviceName: string; track: Track; position: number; isPlaying: boolean; updatedAt: number } | null;

const PLAYING_MS = 30_000;
const IDLE_MS = 60_000;

const DEVICE_NAME = isTauri() ? "Desktop app" : "Web player";

function deviceId(): string {
  const key = "vira.device.id";
  let id = localStorage.getItem(key);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(key, id);
  }
  return id;
}

// Only what's needed to play it on another device. Local file paths and stream links stay here.
export const portable = (t: Track): Track => ({
  id: t.id,
  title: t.title,
  artist: t.artist,
  album: t.album,
  duration: t.duration,
  cover: t.cover?.startsWith("http") ? t.cover : "",
  ...(t.provider ? { provider: t.provider } : {}),
  ...(t.sourceUrl ? { sourceUrl: t.sourceUrl } : {}),
  ...(t.isrc ? { isrc: t.isrc } : {}),
});

export const playableElsewhere = (t: Track) => !t.id.startsWith("local") && t.provider !== "local";

interface Options {
  signedIn: boolean;
  track: Track | null;
  isPlaying: boolean;
  position: () => number;
  /** Stop playing here, because another device took over. */
  pause: () => void;
  notify: (text: string) => void;
  /** Load the song the person was last in the middle of, paused at that spot. */
  resume: (track: Track, position: number) => void;
}

/**
 * Keeps the person's devices in step, like Spotify Connect: each one reports what it plays,
 * the last one to press play is the one that plays, and the others pause and offer to switch back.
 */
export function useDevicePlayback({ signedIn, track, isPlaying, position, pause, notify, resume }: Options) {
  const id = useRef(deviceId()).current;
  const [remote, setRemote] = useState<RemotePlayback | null>(null);
  /** Set when the person pressed play here while another device was playing. */
  const [askSwitch, setAskSwitch] = useState<RemotePlayback | null>(null);
  const allowNext = useRef(false);
  const wasPlaying = useRef(false);
  const lastTrackId = useRef<string | null>(null);
  const live = useRef({ track, isPlaying, position, pause, notify, resume });
  live.current = { track, isPlaying, position, pause, notify, resume };
  const resumed = useRef(false);

  const take = useCallback(
    (np: NowPlaying) => {
      const other = np && np.deviceId !== id && np.isPlaying ? np : null;
      setRemote(other ? { deviceName: other.deviceName, track: other.track, position: other.position, updatedAt: other.updatedAt } : null);
      return other;
    },
    [id],
  );

  const report = useCallback(
    async (start: boolean) => {
      const { track: t, isPlaying: playing, position: pos } = live.current;
      if (!t || !playableElsewhere(t)) return;
      try {
        const res = await apiFetch<{ active: boolean; current: NowPlaying }>("/api/v1/me/now-playing", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ deviceId: id, deviceName: DEVICE_NAME, track: portable(t), position: Math.floor(pos()), isPlaying: playing, start }),
        });
        const other = take(res.current);
        if (!res.active && live.current.isPlaying && other) {
          live.current.pause();
          live.current.notify(`Now playing on ${other.deviceName}`);
        }
      } catch {
        // Offline or signed out: this device just plays on its own.
      }
    },
    [id, take],
  );

  // Pressing play here while another device plays asks first. A new song while already playing doesn't.
  useEffect(() => {
    if (!signedIn) return;
    const started = isPlaying && !wasPlaying.current;
    const stopped = !isPlaying && wasPlaying.current;
    const newTrack = isPlaying && track?.id !== lastTrackId.current;
    wasPlaying.current = isPlaying;
    lastTrackId.current = track?.id ?? null;
    if (started && remote && !allowNext.current) {
      pause();
      setAskSwitch(remote);
      return;
    }
    if (started || newTrack) {
      allowNext.current = false;
      void report(true);
    } else if (stopped && track) {
      // Paused here: the other devices stop showing it as playing. A song only loaded, such as
      // one picked up from last time, isn't reported, or it would save its spot as 0:00.
      void report(false);
    }
  }, [signedIn, isPlaying, track?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Check in now and then: report while playing, otherwise look at the other devices. Changes come in live
  // below, so this only keeps the spot saved and notices a device that vanished.
  useEffect(() => {
    if (!signedIn) return setRemote(null);
    let last = 0;
    const tick = () => {
      last = Date.now();
      if (document.hidden && !live.current.isPlaying) return;
      if (live.current.isPlaying) void report(false);
      else
        apiFetch<{ nowPlaying: NowPlaying }>("/api/v1/me/now-playing")
          .then((r) => take(r.nowPlaying))
          .catch(() => {});
    };
    tick();
    const timer = window.setInterval(() => {
      // A little early, so a timer that's a moment off doesn't skip a turn.
      if (Date.now() - last > (live.current.isPlaying ? PLAYING_MS : IDLE_MS) - 1000) tick();
    }, 10_000);
    const onFocus = () => {
      if (Date.now() - last > 5_000) tick();
    };
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [signedIn, report, take]);

  // Listen live: when another device starts playing, pause here at once instead of at the next check-in.
  useEffect(() => {
    if (!signedIn) return;
    const onEvent = (np: NowPlaying) => {
      const other = take(np);
      if (other && live.current.isPlaying) {
        live.current.pause();
        live.current.notify(`Now playing on ${other.deviceName}`);
      }
    };
    return liveEvents<{ nowPlaying: NowPlaying }>("/api/v1/me/now-playing/stream", { onData: (d) => onEvent(d.nowPlaying) });
  }, [signedIn, take]);

  // On opening Vira, pick up the song the person was in the middle of, on whichever device.
  useEffect(() => {
    if (!signedIn || resumed.current) return;
    resumed.current = true;
    apiFetch<{ nowPlaying: NowPlaying; last: { track: Track; position: number } | null }>("/api/v1/me/now-playing")
      .then((r) => {
        take(r.nowPlaying);
        if (r.last?.track?.id && !live.current.track) live.current.resume(r.last.track, r.last.position);
      })
      .catch(() => {});
  }, [signedIn, take]);

  // Save the spot when the app or tab closes, so it can be picked up next time.
  useEffect(() => {
    const save = () => {
      const t = live.current.track;
      if (!signedIn || !t || !playableElsewhere(t) || !live.current.isPlaying) return;
      void report(false);
    };
    window.addEventListener("pagehide", save);
    window.addEventListener("beforeunload", save);
    return () => {
      window.removeEventListener("pagehide", save);
      window.removeEventListener("beforeunload", save);
    };
  }, [signedIn, report]);

  /** Play here anyway: the next press of play isn't asked about. */
  const allowPlayHere = useCallback(() => {
    allowNext.current = true;
    setAskSwitch(null);
    setRemote(null);
  }, []);

  return { remote, askSwitch, allowPlayHere, dismissSwitch: () => setAskSwitch(null) };
}
