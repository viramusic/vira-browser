import {
    useCallback,
    useEffect,
    useRef,
    useState,
    type RefObject,
} from "react";
import type { Track } from "@/types";
import { apiFetch } from "@/lib/viraApi";
import { API_ORIGIN, clamp } from "@/lib/utils";
import { liveEvents } from "@/lib/live";
import { playableElsewhere, portable } from "@/lib/devices";

type RoomState = {
    track: Track | null;
    next: Track | null;
    upcoming?: Track[];
    open?: boolean;
    position: number;
    at: number;
    isPlaying: boolean;
    moving: boolean;
};
type RoomEvent =
    | { ended: true; request?: undefined }
    | { ended?: undefined; request: { by: string; tracks: Track[] } }
    | {
          ended?: undefined;
          request?: undefined;
          host: string;
          people: string[];
          state: RoomState | null;
      };

export type Room = {
    code: string;
    role: "host" | "guest";
    host: string;
    people: string[];
    /** Guests may add songs. */ open: boolean;
    upcoming: Track[];
};
export type RoomInvite = {
    host: string;
    people: number;
    track: { title: string; artist: string; cover: string } | null;
};

export const peekRoom = (code: string) =>
    apiFetch<RoomInvite>(`/api/v1/share/listen/${code}`);

const endRoom = (code: string) =>
    apiFetch(`/api/v1/listen/${code}`, { method: "DELETE" }).catch(() => {});

const SAVED = "vira.listen"; // for this tab only, so a reload can carry on
export function savedRoom(): { code: string; role: Room["role"] } | null {
    try {
        const s = JSON.parse(sessionStorage.getItem(SAVED) || "null");
        return s &&
            /^[a-z0-9]{16}$/.test(s.code) &&
            (s.role === "host" || s.role === "guest")
            ? s
            : null;
    } catch {
        return null;
    }
}

/** How far this device's clock is from the server's, from the quickest of a few round trips. */
async function clockOffset(): Promise<number> {
    let best = { trip: Infinity, offset: 0 };
    for (let i = 0; i < 5; i++) {
        try {
            const sent = Date.now();
            const { now } = (await (
                await fetch(`${API_ORIGIN}/api/v1/listen/clock`)
            ).json()) as { now: number };
            const trip = Date.now() - sent;
            if (Number.isFinite(now) && trip < best.trip)
                best = { trip, offset: now - (sent + trip / 2) };
        } catch {
            /* the other tries will do */
        }
    }
    return best.offset;
}

const SEEK_OVER = 0.75; // seconds apart before jumping; less is made up by playing slightly faster or slower
const CLOSE_ENOUGH = 0.03;

interface Options {
    audioRef: RefObject<HTMLAudioElement | null>;
    track: Track | null;
    next: Track | null | undefined;
    /** Hosts: what's coming up, shown to everyone. */
    upcoming: Track[];
    isPlaying: boolean;
    setPlaying: (playing: boolean) => void;
    /** Guests: load the host's song at this spot. */
    show: (track: Track, at: number, playing: boolean) => void;
    /** Guests: get the host's next song ready. */
    prepare: (track: Track) => void;
    /** Hosts: a guest added these. */
    addSongs: (tracks: Track[]) => void;
    notify: (text: string) => void;
}

const ids = (list: Track[]) =>
    list.map((t) => `${t.id}|${t.addedBy ?? ""}`).join("\n");
/** Songs arriving from someone else: only the known fields, so nothing extra comes along. */
const incoming = (t: Track): Track => ({
    ...portable(t),
    ...(t.queueSource === "recommended"
        ? { queueSource: "recommended" as const }
        : {}),
    ...(typeof t.addedBy === "string"
        ? { addedBy: t.addedBy.slice(0, 40) }
        : {}),
});

/**
 * Listen together. The host's player is the source of truth: it reports its song and spot, stamped with
 * server time, and each guest works out where the host is right now and keeps its own player there.
 */
export function useListenTogether(options: Options) {
    const [room, setRoom] = useState<Room | null>(null);
    const live = useRef(options);
    live.current = options;
    const roomRef = useRef<Room | null>(null);
    roomRef.current = room;
    const stopFeed = useRef<() => void>(() => {});
    const offset = useRef(0);
    const unmounted = useRef(false);
    const state = useRef<RoomState | null>(null);

    // Guest side: what the room last asked this player to do, so the person's own play and pause stand out.
    const wanted = useRef(false);
    const held = useRef(false);
    const shown = useRef({ id: "", at: 0 });
    const prepared = useRef("");
    const seek = useRef({ at: 0, lead: 0, measured: true });
    // Host side: the last report sent.
    const sent = useRef<
        | (Omit<RoomState, "track" | "next" | "upcoming" | "open"> & {
              track: string;
              next: string;
              upcoming: string;
              open: boolean;
          })
        | null
    >(null);
    const sending = useRef(false);
    const waitUntil = useRef(0);
    const open = useRef(true);

    const close = useCallback((text?: string, forget = true) => {
        stopFeed.current();
        stopFeed.current = () => {};
        if (forget)
            try {
                sessionStorage.removeItem(SAVED);
            } catch {
                /* private mode */
            }
        if (live.current.audioRef.current)
            live.current.audioRef.current.playbackRate = 1;
        state.current = null;
        sent.current = null;
        held.current = false;
        roomRef.current = null;
        setRoom(null);
        if (text) live.current.notify(text);
    }, []);

    const serverNow = () => Date.now() + offset.current;
    /** This device's player, if it has the given song loaded. */
    const player = (id: string | undefined) => {
        const a = live.current.audioRef.current;
        return a && id && a.dataset.viraTrack === id ? a : null;
    };

    const report = useCallback(async () => {
        const r = roomRef.current;
        if (
            r?.role !== "host" ||
            sending.current ||
            Date.now() < waitUntil.current
        )
            return;
        const { track, next, isPlaying } = live.current;
        const upcoming = live.current.upcoming
            .filter(playableElsewhere)
            .slice(0, 20);
        const shareable = track && playableElsewhere(track) ? track : null;
        const a = player(track?.id);
        const now = {
            track: shareable?.id ?? "",
            next: next && playableElsewhere(next) ? next.id : "",
            upcoming: ids(upcoming),
            open: open.current,
            position: Math.max(0, a?.currentTime ?? 0),
            at: serverNow(),
            isPlaying,
            moving:
                isPlaying &&
                !!a &&
                !a.paused &&
                !a.seeking &&
                a.readyState >= 3,
        };
        const last = sent.current;
        if (last) {
            const same =
                last.track === now.track &&
                last.next === now.next &&
                last.isPlaying === now.isPlaying &&
                last.moving === now.moving &&
                last.upcoming === now.upcoming &&
                last.open === now.open;
            const since = (now.at - last.at) / 1000;
            const expected = last.position + (last.moving ? since : 0);
            const drifted = Math.abs(expected - now.position) > 0.15;
            if (same && since < 15 && !(drifted && since > 0.9)) return;
        }
        sending.current = true;
        try {
            await apiFetch(`/api/v1/listen/${r.code}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    ...now,
                    track: shareable && portable(shareable),
                    next: now.next ? portable(next!) : null,
                    upcoming: upcoming.map(incoming),
                }),
            });
            sent.current = now;
        } catch {
            waitUntil.current = Date.now() + 3_000; // offline or busy: send it again shortly
            sent.current = null;
        } finally {
            sending.current = false;
        }
    }, []);

    const follow = useCallback(() => {
        const s = state.current;
        if (roomRef.current?.role !== "guest" || !s) return;
        const { track, isPlaying, setPlaying, show, prepare } = live.current;
        const play = (on: boolean) => {
            wanted.current = on;
            if (isPlaying !== on) setPlaying(on);
        };
        if (!s.track) return play(false);
        const target =
            s.position +
            (s.moving ? Math.max(0, (serverNow() - s.at) / 1000) : 0);
        const want = s.isPlaying && !held.current;

        if (track?.id !== s.track.id) {
            if (
                shown.current.id === s.track.id &&
                Date.now() - shown.current.at < 2_000
            )
                return; // on its way
            shown.current = { id: s.track.id, at: Date.now() };
            wanted.current = want;
            show(s.track, target, want);
            return;
        }
        if (isPlaying !== want) return play(want);
        if (
            s.next &&
            s.moving &&
            target > 5 &&
            prepared.current !== s.next.id
        ) {
            prepared.current = s.next.id;
            prepare(s.next);
        }

        const a = player(s.track.id);
        if (!a || !want || a.error || a.seeking || a.readyState < 1) return;
        if (!s.moving) {
            // The host's song is loading: wait at their spot instead of running ahead.
            if (!a.paused) a.pause();
            return;
        }
        if (Number.isFinite(a.duration) && target > a.duration - 0.5) return; // the next song is about to come
        if (a.paused) {
            if (Math.abs(target - a.currentTime) > 0.1) a.currentTime = target;
            void a.play().catch(() => {});
            return;
        }
        if (a.readyState < 3) return;
        const drift = target - a.currentTime;
        const since = Date.now() - seek.current.at;
        if (!seek.current.measured && since > 1_000) {
            // Jumping takes a moment to load. Aim that much further ahead next time.
            seek.current.measured = true;
            seek.current.lead = clamp(seek.current.lead + drift, 0, 2);
        }
        if (Math.abs(drift) > SEEK_OVER) {
            if (since < 3_000) return;
            seek.current = {
                at: Date.now(),
                lead: seek.current.lead,
                measured: false,
            };
            a.playbackRate = 1;
            a.currentTime = Math.max(0, target + seek.current.lead);
        } else {
            a.playbackRate =
                Math.abs(drift) < CLOSE_ENOUGH
                    ? 1
                    : 1 + clamp(drift * 0.4, -0.06, 0.06);
        }
    }, []);

    // A guest pressing pause steps out of the music, not the room. Pressing play catches up with the host.
    useEffect(() => {
        if (room?.role !== "guest" || options.isPlaying === wanted.current)
            return;
        if (!options.isPlaying) {
            wanted.current = false;
            held.current = true;
        } else if (state.current?.isPlaying) {
            wanted.current = true;
            held.current = false;
            follow();
        } else {
            wanted.current = false;
            held.current = false;
            live.current.setPlaying(false);
            live.current.notify(`${room.host} has paused the music.`);
        }
    }, [room, options.isPlaying, follow]);

    // The host's changes go out at once; seeking and loading are picked up twice a second.
    const role = room?.role;
    useEffect(() => {
        if (!role) return;
        const tick = role === "host" ? () => void report() : follow;
        tick();
        const timer = window.setInterval(tick, 500);
        return () => window.clearInterval(timer);
    }, [
        role,
        options.track?.id,
        options.isPlaying,
        options.upcoming,
        report,
        follow,
    ]);

    /** Resolves once in the room, or with the reason it can't be joined. */
    const enter = useCallback(
        async (code: string, as: Room["role"]): Promise<string | null> => {
            const before = roomRef.current;
            close(undefined, false);
            if (before?.role === "host" && before.code !== code)
                void endRoom(before.code);
            offset.current = await clockOffset();
            // Signing in shows the app, checks the account, then shows it again. Only the one that stays joins.
            if (unmounted.current) return "";
            return new Promise<string | null>((resolve) => {
                let joined = false;
                let misses = 0;
                stopFeed.current = liveEvents<RoomEvent>(
                    `/api/v1/listen/${code}/stream?${as === "guest" ? "as=guest" : "requests=1"}`,
                    {
                        onData: (e) => {
                            if (e.ended)
                                return close(
                                    as === "guest"
                                        ? "The host ended the listening room. The music is yours again."
                                        : undefined,
                                );
                            misses = 0;
                            if (e.request) {
                                const { by, tracks } = e.request;
                                const songs = tracks.map((t) => ({
                                    ...portable(t),
                                    addedBy: by,
                                }));
                                if (
                                    as !== "host" ||
                                    !open.current ||
                                    songs.length === 0
                                )
                                    return;
                                live.current.addSongs(songs);
                                live.current.notify(
                                    songs.length === 1
                                        ? `${by} added “${songs[0].title}”`
                                        : `${by} added ${songs.length} songs`,
                                );
                                return;
                            }
                            if (!joined) {
                                joined = true;
                                wanted.current = live.current.isPlaying;
                                shown.current = { id: "", at: 0 };
                                try {
                                    sessionStorage.setItem(
                                        SAVED,
                                        JSON.stringify({ code, role: as }),
                                    );
                                } catch {
                                    /* private mode */
                                }
                                resolve(null);
                            }
                            const s = e.state;
                            state.current = s && {
                                ...s,
                                track: s.track && incoming(s.track),
                                next: s.next && incoming(s.next),
                            };
                            const upcoming = (s?.upcoming ?? []).map(incoming);
                            const next: Room = {
                                code,
                                role: as,
                                host: e.host,
                                people: e.people,
                                open: as === "host" ? open.current : !!s?.open,
                                upcoming,
                            };
                            roomRef.current = next;
                            setRoom((r) =>
                                r &&
                                r.code === code &&
                                r.host === e.host &&
                                r.people.join("\n") === e.people.join("\n") &&
                                r.open === next.open &&
                                ids(r.upcoming) === ids(upcoming)
                                    ? r
                                    : next,
                            );
                            if (as === "guest") follow();
                        },
                        onRefused: (status, message) => {
                            if (joined && status === 404 && ++misses < 6) {
                                // The server restarted: the host's next report puts the room back.
                                sent.current = null;
                                return true;
                            }
                            if (joined && (status >= 500 || status === 429))
                                return true;
                            const reason =
                                message ||
                                "Couldn't open that listening room. Try again.";
                            if (joined) close(reason);
                            resolve(reason);
                            return false;
                        },
                    },
                );
            });
        },
        [close, follow],
    );

    const start = useCallback(async () => {
        const { code } = await apiFetch<{ code: string }>("/api/v1/listen", {
            method: "POST",
        });
        const problem = await enter(code, "host");
        if (problem) throw new Error(problem);
    }, [enter]);

    const leave = useCallback(() => {
        const r = roomRef.current;
        close(
            r?.role === "guest"
                ? "You left. The music is yours again."
                : undefined,
        );
        if (r?.role === "host") void endRoom(r.code);
    }, [close]);

    /** Guests: add songs to the host's queue. */
    const request = useCallback(async (tracks: Track[]) => {
        const r = roomRef.current;
        const songs = tracks
            .filter(playableElsewhere)
            .slice(0, 10)
            .map(portable);
        if (r?.role !== "guest") return;
        if (songs.length === 0)
            return live.current.notify(
                "Files on your device can't be added to a room.",
            );
        try {
            await apiFetch(`/api/v1/listen/${r.code}/queue`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ tracks: songs }),
            });
            const skipped = tracks.length - songs.length;
            live.current.notify(
                songs.length === 1 && !skipped
                    ? `Added to ${r.host}'s queue`
                    : `Added ${songs.length} ${songs.length === 1 ? "song" : "songs"} to ${r.host}'s queue${tracks.length > 10 ? ", the most at once" : ""}`,
            );
        } catch (err) {
            live.current.notify(
                err instanceof Error
                    ? err.message
                    : "Couldn't add that song. Try again.",
            );
        }
    }, []);

    /** Hosts: let guests add songs, or stop them. */
    const setOpen = useCallback(
        (on: boolean) => {
            open.current = on;
            setRoom((r) => r && { ...r, open: on });
            void report();
        },
        [report],
    );

    // After a reload, a host carries straight on. A guest is asked again, because browsers need a click to play.
    useEffect(() => {
        unmounted.current = false;
        const saved = savedRoom();
        if (saved?.role === "host") {
            void enter(saved.code, "host").then((problem) => {
                if (problem) close();
            });
        }
        return () => {
            unmounted.current = true;
            stopFeed.current();
        };
    }, [enter, close]);

    return {
        room,
        start,
        join: (code: string) => enter(code, "guest"),
        leave,
        request,
        setOpen,
    };
}
