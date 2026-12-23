import { useCallback, useEffect, useRef, useState } from "react";
import type { Track } from "@/types";
import { isTauri } from "@/lib/utils";
import { openPlaybackSocket, type PlaybackSocket } from "@/lib/playbackSocket";

/** What another of the person's devices is playing. */
export type RemotePlayback = {
    deviceName: string;
    track: Track;
    position: number;
    updatedAt: number;
};

type NowPlaying = {
    deviceId: string;
    deviceName: string;
    track: Track;
    position: number;
    isPlaying: boolean;
    updatedAt: number;
} | null;

/** While playing, the spot is saved this often. Everything else is sent when it happens. */
const SAVE_MS = 30_000;
/** A jump this big, in seconds, means the person skipped within the song. */
const SKIP = 3;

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

export const playableElsewhere = (t: Track) =>
    !t.id.startsWith("local") && t.provider !== "local";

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
export function useDevicePlayback({
    signedIn,
    track,
    isPlaying,
    position,
    pause,
    notify,
    resume,
}: Options) {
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
            setRemote(
                other
                    ? {
                          deviceName: other.deviceName,
                          track: other.track,
                          position: other.position,
                          updatedAt: other.updatedAt,
                      }
                    : null,
            );
            return other;
        },
        [id],
    );

    const socket = useRef<PlaybackSocket | null>(null);
    /** The last spot sent, to notice skipping within the song. */
    const sent = useRef({ at: 0, position: 0 });
    /** Play was pressed while the connection was down, so say so once it's back. */
    const startLater = useRef(false);

    const report = useCallback(
        (start: boolean) => {
            const {
                track: t,
                isPlaying: playing,
                position: pos,
            } = live.current;
            if (!t || !playableElsewhere(t)) return;
            const position = Math.max(0, pos());
            sent.current = { at: Date.now(), position };
            const ok = socket.current?.send({
                type: "report",
                deviceId: id,
                deviceName: DEVICE_NAME,
                track: portable(t),
                position,
                isPlaying: playing,
                start,
            });
            if (start || !playing) startLater.current = start && !ok;
        },
        [id],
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
            report(true);
        } else if (stopped && track) {
            // Paused here: the other devices stop showing it as playing. A song only loaded, such as
            // one picked up from last time, isn't reported, or it would save its spot as 0:00.
            report(false);
        }
    }, [signedIn, isPlaying, track?.id]); // eslint-disable-line react-hooks/exhaustive-deps

    // One live connection: this device says what it plays, and hears at once when another one starts, stops or skips.
    useEffect(() => {
        if (!signedIn) return setRemote(null);
        const heard = (np: NowPlaying) => {
            const other = take(np);
            if (other && live.current.isPlaying) {
                live.current.pause();
                live.current.notify(`Now playing on ${other.deviceName}`);
            }
        };
        const connection = (socket.current = openPlaybackSocket({
            onReady: (m: {
                nowPlaying: NowPlaying;
                last: { track: Track; position: number } | null;
            }) => {
                const start = startLater.current;
                // Play was pressed here while offline, so this device goes first.
                if (start) take(null);
                else heard(m.nowPlaying);
                if (live.current.isPlaying) report(start);
                startLater.current = false;
                // On opening Vira, pick up the song the person was in the middle of, on whichever device.
                if (resumed.current) return;
                resumed.current = true;
                if (m.last?.track?.id && !live.current.track)
                    live.current.resume(m.last.track, m.last.position);
            },
            onMessage: (m) => {
                if (m.type === "now") heard(m.nowPlaying);
                else if (m.type === "reported")
                    m.active ? take(m.current) : heard(m.current);
            },
        }));
        return () => {
            connection.close();
            socket.current = null;
        };
    }, [signedIn, report, take]);

    // While playing, watch for skips within the song and save the spot now and then.
    useEffect(() => {
        if (!signedIn || !isPlaying) return;
        const timer = window.setInterval(() => {
            const { at, position: from } = sent.current;
            const now = live.current.position();
            const passed = (Date.now() - at) / 1000;
            // Behind is often just a song still loading, so that waits for the next save unless it went back past the last spot.
            if (
                passed * 1000 >= SAVE_MS ||
                now > from + passed + SKIP ||
                now < from - 1
            )
                report(false);
        }, 1_000);
        return () => window.clearInterval(timer);
    }, [signedIn, isPlaying, report]);

    /** Play here anyway: the next press of play isn't asked about. */
    const allowPlayHere = useCallback(() => {
        allowNext.current = true;
        setAskSwitch(null);
        setRemote(null);
    }, []);

    return {
        remote,
        askSwitch,
        allowPlayHere,
        dismissSwitch: () => setAskSwitch(null),
    };
}
