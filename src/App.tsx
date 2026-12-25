import ArtistBrowser from "@/views/ArtistView";
import { useMediaSession } from "@/lib/mediaSession";
import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
    type ComponentProps,
} from "react";
import ClassicNav, { Shelf } from "@/components/ClassicNav";
import StudioSidebar from "@/components/StudioSidebar";
import FloatNav from "@/components/FloatNav";
import PlayerBar from "@/components/PlayerBar";
import { LayoutContext, applyLayoutToDocument } from "@/lib/layout";
import { applyCustomLayout, isOffShortcut, setCustomLayout, useCustomLayout } from "@/lib/customLayout";
import LayoutEditor from "@/components/LayoutEditor";
import FreeShell from "@/components/FreeShell";
import VideoPanel from "@/components/VideoPanel";
import { MonitorSpeaker } from "lucide-react";
import { Backdrop } from "@/components/Modal";
import RemoteProgress, { remoteTime } from "@/components/RemoteProgress";
import MobileShell, { useIsPhone } from "@/components/MobileShell";
import SharedPlaylistModal from "@/views/SharedPlaylistModal";
import { TrackMenuHost } from "@/components/TrackMenu";
import LyricsPanel from "@/components/LyricsPanel";
import HomeView from "@/views/HomeView";
import DiscoverView from "@/views/DiscoverView";
import SearchOverlay from "@/views/SearchOverlay";
import LibraryView from "@/views/LibraryView";
import CollectionView from "@/views/CollectionView";
import SettingsModal from "@/views/SettingsModal";
import ProfileModal from "@/views/ProfileModal";
import AuthView from "@/views/AuthView";
import VerifyEmailView from "@/views/VerifyEmailView";
import OnboardingView from "@/views/OnboardingView";
import { useMusicVideo } from "@/lib/useMusicVideo";
import {
    linkFor,
    linkFromAddress,
    loadSharedPlaylist,
    loadSharedTrack,
    parseLink,
    shareId,
    type SharedPlaylist,
} from "@/lib/share";
import { soundOf } from "@/lib/media";
import { matchingVideo } from "@/lib/videoMatch";
import { useDevicePlayback } from "@/lib/devices";
import { savedRoom, useListenTogether } from "@/lib/listen";
import ListenModal from "@/components/ListenModal";
import { getTime, onTime, setTime as setCurrentTime } from "@/lib/clock";
import { pickSimilar } from "@/lib/similar";
import { applyThemeToDocument, applyThemeWithWipe } from "@/lib/theme";
import {
    applyWaveConfig,
    getConfig,
    saveConfig,
    setDiscordRpc,
    setMiniPlayer,
} from "@/lib/tauri";
import Holiday, { isHolidaySeason } from "@/components/Holiday";
import { equalize } from "@/lib/equalizer";
import type { Mix } from "@/lib/mixes";
import {
    DEFAULT_CONFIG,
    type AppConfig,
    type Track,
    type Route,
    type WaveConfig,
} from "@/types";
import { API_ORIGIN, mediaUrl, clamp, cn, trackCover, uid } from "@/lib/utils";
import {
    clearSession,
    getSessionUser,
    refreshUser,
    resetTokenFromAddress,
    type AuthUser,
} from "@/lib/auth";
import {
    getOnboardingState,
    getSimilarTracks,
    postListeningHistory,
    authHeaders,
} from "@/lib/viraApi";
import { isTauri } from "@/lib/utils";
import { ActionsProvider, type Actions } from "@/lib/actions";
import { usePlaylists } from "@/lib/usePlaylists";
import { usePlays } from "@/lib/usePlays";
import { useProfile } from "@/lib/profile";
import {
    connectMain,
    type MiniCommand,
    type MiniState,
} from "@/lib/miniPlayer";
import { matchShortcut } from "@/lib/shortcuts";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

function onboardingDoneKey(userId?: string | null) {
    return `vira.onboarding.done.${userId || "guest"}`;
}

const PENDING_LINK = "vira.pendingLink";
if (typeof window !== "undefined" && !isTauri()) {
    const url = linkFromAddress(window.location);
    if (url) {
        sessionStorage.setItem(PENDING_LINK, url);
        window.history.replaceState(null, "", "/");
    }
}

export default function App() {
    const [resetToken, setResetToken] = useState(resetTokenFromAddress);
    const [authUser, setAuthUser] = useState<AuthUser | null>(null);
    const [authChecked, setAuthChecked] = useState(false);
    const [onboardingChecked, setOnboardingChecked] = useState(false);
    const [needsOnboarding, setNeedsOnboarding] = useState(false);

    useEffect(() => {
        let mounted = true;
        // Sign-in and onboarding should use the saved theme too.
        void getConfig().then((cfg) => {
            applyThemeToDocument(cfg.theme, cfg.accent);
            applyLayoutToDocument(cfg.layout);
        });
        void getSessionUser()
            .then((u) => {
                if (!mounted) return;
                setAuthUser(u);
                setAuthChecked(true);
                // The saved copy may be old: they may have confirmed their email or set a password elsewhere.
                if (u)
                    void refreshUser()
                        .then((fresh) => {
                            if (mounted && fresh)
                                setAuthUser((now) =>
                                    now?.id === fresh.id ? fresh : now,
                                );
                        })
                        .catch(() => {});
            })
            .catch(() => {
                if (mounted) setAuthChecked(true);
            });
        return () => {
            mounted = false;
        };
    }, []);

    const mustVerify = authUser?.emailVerified === false;
    useEffect(() => {
        let mounted = true;
        if (!authUser || mustVerify) {
            setNeedsOnboarding(false);
            setOnboardingChecked(true);
            return;
        }
        setOnboardingChecked(false);
        (async () => {
            try {
                const state = await getOnboardingState();
                if (!mounted) return;
                const done = !!state.onboardingCompleted;
                localStorage.setItem(
                    onboardingDoneKey(authUser.id),
                    done ? "1" : "0",
                );
                setNeedsOnboarding(!done);
            } catch {
                if (!mounted) return;
                // If API unavailable, don't block existing users. Only show onboarding if we have a local "not done" marker.
                const local = localStorage.getItem(
                    onboardingDoneKey(authUser.id),
                );
                setNeedsOnboarding(local === "0");
            } finally {
                if (mounted) setOnboardingChecked(true);
            }
        })();
        return () => {
            mounted = false;
        };
    }, [authUser?.id, mustVerify]);

    const handleLogout = useCallback(async () => {
        await clearSession();
        setAuthUser(null);
        setNeedsOnboarding(false);
        setOnboardingChecked(true);
    }, []);

    const handleOnboardingDone = useCallback(
        async (prefs?: { musicPreferences?: any; settings?: any }) => {
            if (authUser?.id)
                localStorage.setItem(onboardingDoneKey(authUser.id), "1");
            const theme = prefs?.settings?.theme;
            if (theme === "dark" || theme === "light" || theme === "system") {
                try {
                    const cfg = await getConfig();
                    applyThemeToDocument(theme, cfg.accent);
                    await saveConfig({
                        ...cfg,
                        theme,
                        wave: {
                            ...cfg.wave,
                            autoplaySimilar:
                                prefs?.settings?.autoplay ??
                                cfg.wave.autoplaySimilar,
                        },
                    });
                } catch {}
            } else {
                try {
                    const cfg = await getConfig();
                    await saveConfig({
                        ...cfg,
                        wave: {
                            ...cfg.wave,
                            autoplaySimilar:
                                prefs?.settings?.autoplay ??
                                cfg.wave.autoplaySimilar,
                        },
                    });
                } catch {}
            }
            setNeedsOnboarding(false);
        },
        [authUser?.id],
    );

    // A reset link, even when someone is signed in here already.
    if (resetToken !== null) {
        return (
            <AuthView
                resetToken={resetToken}
                onAuthenticated={(user) => {
                    window.history.replaceState(null, "", "/");
                    setResetToken(null);
                    setAuthUser(user);
                }}
            />
        );
    }

    // Auth gate: show login/register flow on main window when no session exists.
    if (!authChecked) {
        return <div className="h-full w-full bg-app" />;
    }
    if (!authUser) {
        return <AuthView onAuthenticated={setAuthUser} />;
    }
    if (mustVerify) {
        return (
            <VerifyEmailView
                user={authUser}
                onLogout={handleLogout}
                onUser={(u) => (u ? setAuthUser(u) : void handleLogout())}
            />
        );
    }
    if (!onboardingChecked) {
        return <div className="h-full w-full bg-app" />;
    }
    if (needsOnboarding && authUser) {
        return <OnboardingView user={authUser} onDone={handleOnboardingDone} />;
    }

    return (
        <MainApp
            key={authUser?.email ?? "guest"}
            authUser={authUser}
            onUser={setAuthUser}
            onLogout={handleLogout}
        />
    );
}

/** How many seconds before a crossfade the next song starts loading. */
const PREPARE_AHEAD = 30;

function MainApp({
    authUser,
    onUser,
    onLogout,
}: {
    authUser: AuthUser | null;
    onUser: (user: AuthUser) => void;
    onLogout: () => Promise<void>;
}) {
    const [config, setConfig] = useState<AppConfig>(DEFAULT_CONFIG);
    const [configLoaded, setConfigLoaded] = useState(false);
    const [nav, setNav] = useState<{ stack: Route[]; at: number }>({
        stack: [{ view: "home" }],
        at: 0,
    });
    const route = nav.stack[nav.at];
    const [overlay, setOverlay] = useState<
        "search" | "settings" | "profile" | null
    >(null);
    const [toAccount, setToAccount] = useState(false); // open Settings at the account section
    const [passwordLater, setPasswordLater] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);
    const fileRef = useRef<HTMLInputElement>(null);
    const userId = authUser?.id ?? null;
    const playlistsApi = usePlaylists(userId);
    const plays = usePlays(userId);
    const profile = useProfile(authUser);
    const [queue, setQueue] = useState<Track[]>([]);
    const [localTracks, setLocalTracks] = useState<Track[]>([]);
    const [likedMap, setLikedMap] = useState<Record<string, Track>>(() => {
        try {
            const raw = localStorage.getItem("vira.liked.v1");
            if (!raw) return {};
            const parsed = JSON.parse(raw);
            if (
                parsed &&
                typeof parsed === "object" &&
                !Array.isArray(parsed)
            ) {
                const liked = Object.entries(
                    parsed as Record<string, Track>,
                ).filter(([, t]) => t?.id);
                return Object.fromEntries(
                    liked.map(([id, t]) => [
                        id,
                        { ...t, cover: trackCover(t.id, t.cover) },
                    ]),
                );
            }
            return {};
        } catch {
            return {};
        }
    });
    const [currentIndex, setCurrentIndex] = useState(0);
    const [isPlaying, setIsPlaying] = useState(false);
    const [duration, setDuration] = useState(0);
    const [shuffle, setShuffle] = useState(false);
    const [repeat, setRepeat] = useState<"off" | "all" | "one">("off");
    const [showQueue, setShowQueue] = useState(false);
    const [showLyrics, setShowLyrics] = useState(false);

    const audioRef = useRef<HTMLAudioElement | null>(null);
    const pendingSave = useRef<number | null>(null);
    const queueRef = useRef(queue);
    const repeatRef = useRef(repeat);
    const currentIndexRef = useRef(currentIndex);
    const isPlayingRef = useRef(isPlaying);
    const configRef = useRef(config);
    const resolvingTrackIdRef = useRef<string | null>(null);
    const resolveRetryRef = useRef<Record<string, number>>({});
    const audioErrorHandlerRef = useRef<() => void>(() => {});
    const endedGuardRef = useRef<string | null>(null);
    const historySentRef = useRef<string | null>(null);
    const autofillKeyRef = useRef<string | null>(null); // song the recommendations were last requested for
    const autofillBusyRef = useRef(false);
    const advanceWhenFilledRef = useRef(false); // the queue ran out: play the first recommendation once it arrives
    const recentlyPlayedRef = useRef<string[]>([]);
    queueRef.current = queue;
    repeatRef.current = repeat;
    currentIndexRef.current = currentIndex;
    isPlayingRef.current = isPlaying;
    configRef.current = config;

    const currentTrack = queue[currentIndex] ?? null;
    const requestSongsRef = useRef<(tracks: Track[]) => void>(() => {});
    // Listen together: "guest" while following someone else's music.
    const roomRoleRef = useRef<"host" | "guest" | null>(null);
    const isGuest = () => roomRoleRef.current === "guest";
    /** Guests don't pick the songs. Says so, and returns true, when that's who is asking. */
    const guestBlocked = useCallback(() => {
        if (!isGuest()) return false;
        setNotice(
            "The host picks what plays. To add a song, open its menu and choose Add to queue.",
        );
        return true;
    }, []);
    const startAtRef = useRef<{ id: string; at: number } | null>(null);

    /** The song whose audio has actually started. Lyrics and the video lookup wait for it. */
    const [startedTrackId, setStartedTrackId] = useState<string | null>(null);
    const songStarted = !!currentTrack && startedTrackId === currentTrack.id;
    const {
        activeVideo,
        activeVideoRef,
        videoState,
        toggleVideo,
        prepareVideo,
        videoFailed,
        closeVideo,
    } = useMusicVideo({
        currentTrack,
        songStarted,
        roomRoleRef,
        queueRef,
        currentIndexRef,
        onNotice: setNotice,
        onHideLyrics: () => setShowLyrics(false),
    });

    useEffect(() => {
        try {
            localStorage.setItem("vira.liked.v1", JSON.stringify(likedMap));
        } catch {}
    }, [likedMap]);

    // Initial config load
    useEffect(() => {
        let mounted = true;
        getConfig().then((cfg) => {
            if (!mounted) return;
            setConfig(cfg);
            applyThemeToDocument(cfg.theme, cfg.accent);
            applyLayoutToDocument(cfg.layout);
            document.documentElement.dataset.reducedMotion = cfg.reducedMotion
                ? "true"
                : "false";
            setConfigLoaded(true);
        });
        return () => {
            mounted = false;
        };
    }, []);

    // Keep system theme in sync
    useEffect(() => {
        if (config.theme !== "system") return;
        const mq = window.matchMedia("(prefers-color-scheme: dark)");
        const handler = () => applyThemeToDocument("system", config.accent);
        mq.addEventListener("change", handler);
        return () => mq.removeEventListener("change", handler);
    }, [config.theme, config.accent]);

    // Persist config (debounced)
    const persistConfig = useCallback((next: AppConfig) => {
        setConfig(next);
        if (pendingSave.current) window.clearTimeout(pendingSave.current);
        pendingSave.current = window.setTimeout(() => {
            void saveConfig(next);
        }, 250);
    }, []);

    const updateConfig = useCallback(
        (
            patch: Partial<AppConfig>,
            origin?: { x: number; y: number } | null,
        ) => {
            setConfig((prev) => {
                const next: AppConfig = {
                    ...prev,
                    ...patch,
                    wave: { ...prev.wave, ...(patch.wave ?? {}) },
                    overlays: { ...prev.overlays, ...(patch.overlays ?? {}) },
                };
                // Theme/accent changes get the wipe.
                const themeChanged =
                    patch.theme !== undefined || patch.accent !== undefined;
                if (themeChanged) {
                    applyThemeWithWipe(
                        next.theme,
                        next.accent,
                        origin ?? null,
                        next.reducedMotion,
                    );
                }
                if (patch.layout !== undefined)
                    applyLayoutToDocument(next.layout);
                if (patch.reducedMotion !== undefined) {
                    document.documentElement.dataset.reducedMotion =
                        next.reducedMotion ? "true" : "false";
                }
                if (pendingSave.current)
                    window.clearTimeout(pendingSave.current);
                pendingSave.current = window.setTimeout(() => {
                    void saveConfig(next);
                }, 250);
                return next;
            });
        },
        [],
    );

    const resolvePlayableSource = useCallback(
        async (track: Track): Promise<string | undefined> => {
            if (track.source) return track.source;
            try {
                // The exact recording when we know it, so another version with the same name never plays. Otherwise artist and title.
                const q = encodeURIComponent(
                    `${track.artist} ${track.title}`.trim(),
                );
                const params = new URLSearchParams();
                if (track.provider === "monochrome") {
                    params.set("provider", "monochrome");
                    params.set("trackId", track.id);
                }
                if (resolveRetryRef.current[track.id]) params.set("fresh", "1"); // the last link didn't play
                const quality = configRef.current?.audioQuality || "auto";
                if (quality !== "auto") params.set("quality", quality);
                const qs = params.toString();
                // Signed in, the lookup counts against the account's own limit, not the whole connection's.
                const headers = await authHeaders().catch(
                    () => ({}) as Record<string, string>,
                );
                let res = await fetch(
                    `${API_ORIGIN}/v1/resolve/${q}${qs ? `?${qs}` : ""}`,
                    { headers },
                );
                // Too many lookups at once isn't a broken song: wait as long as the server asks, then try again.
                for (let tries = 0; res.status === 429 && tries < 3; tries++) {
                    const wait = Math.min(
                        Number(res.headers.get("retry-after")) || 5,
                        30,
                    );
                    await new Promise((r) => setTimeout(r, wait * 1000));
                    res = await fetch(
                        `${API_ORIGIN}/v1/resolve/${q}${qs ? `?${qs}` : ""}`,
                        { headers },
                    );
                }
                if (!res.ok) return undefined;
                const json = (await res.json()) as any;
                const url =
                    json?.url ||
                    json?.track?.playbackUrl ||
                    json?.resolved?.url;
                if (typeof url === "string" && /^(https?:\/|\/api\/)/.test(url))
                    return mediaUrl(url);
                // YouTube refuses the server but not this PC, so the app plays the video the server found.
                const videoId = matchingVideo(track, json?.lavalink?.info);
                return videoId
                    ? await soundOf(
                          videoId,
                          Boolean(resolveRetryRef.current[track.id]),
                      )
                    : undefined;
            } catch (err) {
                console.warn(
                    "[Vira] Couldn't get a link for",
                    track.title,
                    err,
                );
                return undefined;
            }
        },
        [],
    );

    /** Forget recommendations that are still loading; the song they were for is no longer relevant. */
    const resetAutofill = useCallback(() => {
        autofillKeyRef.current = null;
        autofillBusyRef.current = false;
        advanceWhenFilledRef.current = false;
    }, []);

    const enqueueSimilarTracks = useCallback(
        async (seed: Track, autoAdvance: boolean) => {
            if (isGuest()) return; // the host's queue is the one that counts
            const key =
                `${seed.id}__${seed.title}__${seed.artist}`.toLowerCase();
            if (autofillKeyRef.current === key) {
                if (autoAdvance && autofillBusyRef.current)
                    advanceWhenFilledRef.current = true;
                if (autofillBusyRef.current || !autoAdvance) return;
            }
            autofillKeyRef.current = key;
            autofillBusyRef.current = true;
            advanceWhenFilledRef.current = autoAdvance;

            const pool = await getSimilarTracks(seed).catch(
                () => [] as Track[],
            );
            if (autofillKeyRef.current !== key || isGuest()) return; // another song took over meanwhile
            const advance = advanceWhenFilledRef.current;
            autofillBusyRef.current = false;
            advanceWhenFilledRef.current = false;

            const queued = queueRef.current;
            const additions = pickSimilar(
                seed,
                pool,
                queued,
                recentlyPlayedRef.current,
            );
            if (additions.length === 0) {
                autofillKeyRef.current = null;
                if (advance) setIsPlaying(false);
                return;
            }
            setQueue((prev) => {
                const known = new Set(prev.map((t) => t.id));
                return [...prev, ...additions.filter((t) => !known.has(t.id))];
            });
            if (advance) {
                setCurrentIndex(queued.length);
                setCurrentTime(0);
                setIsPlaying(true);
            }
        },
        [],
    );

    const advanceNextTrackRef = useRef<
        (reason: "ended" | "error" | "manual") => void
    >(() => {});

    const advanceNextTrack = useCallback(
        (reason: "ended" | "error" | "manual") => {
            if (isGuest()) return; // the next song comes from the host
            const q = queueRef.current;
            const idx = currentIndexRef.current;
            const rep = repeatRef.current;
            const cur = q[idx];
            const guardKey = `${reason}:${cur?.id ?? "none"}:${idx}`;
            if (reason === "ended" && endedGuardRef.current === guardKey)
                return;
            if (reason === "ended") endedGuardRef.current = guardKey;

            if (rep === "one" && reason === "ended") {
                const audio = audioRef.current;
                if (audio && cur?.source) {
                    audio.currentTime = 0;
                    setCurrentTime(0);
                    void audio.play().catch(() => {});
                    setIsPlaying(true);
                    return;
                }
                setCurrentTime(0);
                setIsPlaying(true);
                return;
            }

            const autoplay = configRef.current.wave.autoplaySimilar;
            const next = idx + 1;
            // With autoplay off, stop after the user's own songs.
            if (
                next < q.length &&
                (autoplay || q[next].queueSource !== "recommended")
            ) {
                setCurrentIndex(next);
                setCurrentTime(0);
                setIsPlaying(true);
                return;
            }
            if (rep === "all" && q.length > 0) {
                setCurrentIndex(0);
                setCurrentTime(0);
                setIsPlaying(true);
                return;
            }

            if (autoplay && cur) {
                void enqueueSimilarTracks(cur, true);
                return;
            }
            setIsPlaying(false);
        },
        [enqueueSimilarTracks],
    );
    advanceNextTrackRef.current = advanceNextTrack;

    // A song that won't play is skipped. If several in a row won't, something bigger is wrong, so stop.
    const failedInARowRef = useRef(0);
    const skipBrokenRef = useRef(() => {});
    skipBrokenRef.current = () => {
        const broken = queueRef.current[currentIndexRef.current];
        if (isGuest())
            return setNotice(
                `Couldn't play “${broken?.title}” here. You'll be back in on the next song.`,
            );
        const title = broken?.title;
        if (++failedInARowRef.current >= 3) {
            failedInARowRef.current = 0;
            // Pressing play gets a new link.
            if (broken?.source)
                setQueue((prev) =>
                    prev.map((t) =>
                        t.id === broken.id ? { ...t, source: undefined } : t,
                    ),
                );
            setIsPlaying(false);
            setNotice(
                "The last 3 songs wouldn't play. Check your connection, then press play.",
            );
            return;
        }
        if (title) setNotice(`Couldn't play “${title}”, so it was skipped.`);
        advanceNextTrackRef.current("error");
    };
    audioErrorHandlerRef.current = () => {
        if (activeVideoRef.current) return videoFailed();
        const q = queueRef.current;
        const idx = currentIndexRef.current;
        const track = q[idx];
        if (!track) {
            advanceNextTrackRef.current("error");
            return;
        }
        const retries = resolveRetryRef.current[track.id] || 0;
        if (track.source && retries < 1) {
            // Bad/expired resolved URL: clear source and let resolver try again once.
            resolveRetryRef.current[track.id] = retries + 1;
            console.warn(
                "[Vira] Audio source failed, retrying resolve once:",
                track.title,
                track.source,
            );
            resolvingTrackIdRef.current = null;
            setQueue((prev) => {
                const next = [...prev];
                const i = next.findIndex((t) => t.id === track.id);
                if (i >= 0) next[i] = { ...next[i], source: undefined };
                return next;
            });
            return;
        }
        console.warn(
            "[Vira] Audio playback failed, skipping track:",
            track.title,
        );
        skipBrokenRef.current();
    };

    // Keep Smart Queue topped up when running low.
    useEffect(() => {
        const cur = queue[currentIndex];
        if (!cur) return;
        if (!(config.wave.smartQueue ?? config.wave.autoplaySimilar)) return;
        if (repeat === "all") return; // the queue loops, so it never runs low
        const remaining = queue.length - (currentIndex + 1);
        if (remaining > 2) return;
        void enqueueSimilarTracks(cur, false);
    }, [
        config.wave.smartQueue,
        config.wave.autoplaySimilar,
        currentIndex,
        enqueueSimilarTracks,
        queue,
        repeat,
    ]);

    // Two audio elements: the active one is audioRef.current. During a crossfade the other one
    // keeps playing the old song while it fades out, and the active one starts the next song.
    const spareAudioRef = useRef<HTMLAudioElement | null>(null);
    const fadeRef = useRef<{ old: HTMLAudioElement; timer: number } | null>(
        null,
    );

    const finishFade = useCallback(() => {
        const fade = fadeRef.current;
        if (!fade) return;
        window.clearInterval(fade.timer);
        fadeRef.current = null;
        fade.old.pause();
        delete fade.old.dataset.viraSrc;
        delete fade.old.dataset.viraTrack;
        fade.old.removeAttribute("src");
        fade.old.load();
        if (audioRef.current)
            audioRef.current.volume = clamp(configRef.current.volume, 0, 1);
    }, []);

    /** The song that follows the current one, by the same rules advanceNextTrack uses. */
    const followingTrack = (): Track | undefined => {
        if (isGuest()) return undefined;
        const q = queueRef.current;
        const next = q[currentIndexRef.current + 1];
        if (
            next &&
            (configRef.current.wave.autoplaySimilar ||
                next.queueSource !== "recommended")
        )
            return next;
        return repeatRef.current === "all" && q.length > 1 ? q[0] : undefined;
    };

    // Ahead of a crossfade, the next song is loaded on the spare element, so it can start the
    // moment the fade does. The key is the pair of songs it was loaded for, so each loads once.
    const preparedRef = useRef<string | null>(null);
    const prepareNextRef = useRef(() => {});
    prepareNextRef.current = () => {
        const cur = queueRef.current[currentIndexRef.current];
        const next = followingTrack();
        const spare = spareAudioRef.current;
        if (!cur || !next || !spare || fadeRef.current) return;
        const key = `${cur.id}>${next.id}`;
        if (preparedRef.current === key) return;
        preparedRef.current = key;
        delete spare.dataset.viraSrc;
        delete spare.dataset.viraTrack;
        void resolvePlayableSource(next).then((source) => {
            // Skipped, reordered or switched players while the link was on its way.
            if (
                !source ||
                preparedRef.current !== key ||
                spareAudioRef.current !== spare ||
                fadeRef.current
            )
                return;
            spare.dataset.viraSrc = source;
            spare.dataset.viraTrack = next.id;
            spare.preload = "auto";
            spare.volume = 0;
            spare.src = source;
            spare.load();
        });
    };
    /** Whether the spare element holds the next song and could play it right now. */
    const nextIsReady = () => {
        const spare = spareAudioRef.current;
        const next = followingTrack();
        return (
            !!spare &&
            !!next &&
            spare.dataset.viraTrack === next.id &&
            !spare.error &&
            spare.readyState >= 3
        );
    };

    const startCrossfadeRef = useRef((_seconds: number) => {});
    startCrossfadeRef.current = (seconds: number) => {
        const old = audioRef.current;
        const next = spareAudioRef.current;
        const track = followingTrack();
        const source = next?.dataset.viraSrc;
        if (!old || !next || !track || !source || fadeRef.current) return;
        // Swap roles: the old song keeps playing on its element, the next one is loaded on the other.
        audioRef.current = next;
        spareAudioRef.current = old;
        preparedRef.current = null;
        next.volume = 0;
        void next.play().catch(() => {});
        // The queue gets the same link, so the song isn't looked up and loaded again.
        if (track.source !== source)
            setQueue((prev) =>
                prev.map((t) => (t.id === track.id ? { ...t, source } : t)),
            );
        setDuration(
            Number.isFinite(next.duration)
                ? next.duration
                : track.duration || 0,
        );
        const started = performance.now();
        const timer = window.setInterval(() => {
            const k = clamp(
                (performance.now() - started) / (seconds * 1000),
                0,
                1,
            );
            const vol = clamp(configRef.current.volume, 0, 1);
            // Equal-power curves keep the loudness steady through the blend.
            old.volume = vol * Math.cos((k * Math.PI) / 2);
            next.volume = vol * Math.sin((k * Math.PI) / 2);
            if (k >= 1) finishFade();
        }, 50);
        fadeRef.current = { old, timer };
        advanceNextTrackRef.current("manual");
    };

    // Audio element management
    useEffect(() => {
        const releases: (() => void)[] = [];
        const make = () => {
            const el = new Audio();
            el.preload = "metadata";
            releases.push(equalize(el));
            return el;
        };
        const elements = [make(), make()];
        audioRef.current = elements[0];
        spareAudioRef.current = elements[1];
        preparedRef.current = null;

        const detach = elements.map((audio) => {
            // Only the active element drives the player; the fading one just plays out.
            const active = () => audio === audioRef.current;
            const onTimeUpdate = () => {
                if (!active()) return;
                if (audio.currentTime > 0) failedInARowRef.current = 0;
                setCurrentTime(audio.currentTime);
                const fade = configRef.current.crossfade || 0;
                const d = audio.duration;
                const left = d - audio.currentTime;
                if (
                    fade > 0 &&
                    !fadeRef.current &&
                    isPlayingRef.current &&
                    !activeVideoRef.current &&
                    repeatRef.current !== "one" &&
                    Number.isFinite(d) &&
                    d > fade + 5
                ) {
                    if (left > fade + PREPARE_AHEAD) preparedRef.current = null;
                    else prepareNextRef.current();
                    // If the next song is late, the fade starts when it's here, and is shorter.
                    if (left <= fade && left > 0.5 && nextIsReady())
                        startCrossfadeRef.current(left);
                }
            };
            const onMeta = () => {
                if (!active()) return;
                if (Number.isFinite(audio.duration) && audio.duration > 0)
                    setDuration(audio.duration);
            };
            const onPlaying = () => {
                if (active() && audio.dataset.viraTrack)
                    setStartedTrackId(audio.dataset.viraTrack);
            };
            const onEnd = () => {
                if (!active()) return;
                setCurrentTime(0);
                advanceNextTrackRef.current("ended");
            };
            const onError = () => {
                if (active() && isPlayingRef.current)
                    audioErrorHandlerRef.current();
            };
            audio.addEventListener("timeupdate", onTimeUpdate);
            audio.addEventListener("loadedmetadata", onMeta);
            audio.addEventListener("durationchange", onMeta);
            audio.addEventListener("ended", onEnd);
            audio.addEventListener("error", onError);
            audio.addEventListener("playing", onPlaying);
            return () => {
                audio.removeEventListener("playing", onPlaying);
                audio.pause();
                audio.removeEventListener("timeupdate", onTimeUpdate);
                audio.removeEventListener("loadedmetadata", onMeta);
                audio.removeEventListener("durationchange", onMeta);
                audio.removeEventListener("ended", onEnd);
                audio.removeEventListener("error", onError);
            };
        });
        return () => {
            if (fadeRef.current) window.clearInterval(fadeRef.current.timer);
            fadeRef.current = null;
            detach.forEach((off) => off());
            releases.forEach((off) => off());
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Pausing during a crossfade cuts the old song instead of leaving it fading on its own.
    useEffect(() => {
        if (!isPlaying) finishFade();
    }, [isPlaying, finishFade]);

    // Sync audio source/volume
    useEffect(() => {
        const audio = audioRef.current;
        // During a crossfade the fade sets the volumes itself.
        if (!audio || fadeRef.current) return;
        audio.volume = clamp(config.volume, 0, 1);
    }, [config.volume]);

    // Resolve missing source for the current track (Spotify import / Lavalink search results).
    useEffect(() => {
        const track = queue[currentIndex];
        if (!track || track.source || !isPlaying) return;
        if (resolvingTrackIdRef.current === track.id) return;
        resolvingTrackIdRef.current = track.id;
        let cancelled = false;
        (async () => {
            const resolved = await resolvePlayableSource(track);
            if (cancelled) return;
            resolvingTrackIdRef.current = null;
            if (!resolved) {
                skipBrokenRef.current();
                return;
            }
            setQueue((prev) => {
                const next = [...prev];
                const idx = next.findIndex((t) => t.id === track.id);
                if (idx >= 0) next[idx] = { ...next[idx], source: resolved };
                return next;
            });
        })();
        return () => {
            cancelled = true;
            if (resolvingTrackIdRef.current === track.id)
                resolvingTrackIdRef.current = null;
        };
    }, [currentIndex, queue, isPlaying, resolvePlayableSource]);

    // Once a song is playing, have the API look up the next one, so it starts right away.
    const upNext = shuffle ? undefined : queue[currentIndex + 1];
    const upNextRef = useRef(upNext);
    upNextRef.current = upNext;
    const prefetchId =
        isPlaying && currentTrack?.source && upNext && !upNext.source
            ? upNext.id
            : null;
    useEffect(() => {
        if (!prefetchId) return;
        const id = window.setTimeout(() => {
            if (upNextRef.current)
                void resolvePlayableSource(upNextRef.current);
        }, 1500);
        return () => window.clearTimeout(id);
    }, [prefetchId, resolvePlayableSource]);

    useEffect(() => {
        const audio = audioRef.current;
        if (!audio) return;
        const track = queue[currentIndex];
        if (!track) return;
        // Only real sources are playable through <audio>; sourceless tracks get resolved above.
        const source = activeVideo?.audioUrl ?? track.source;
        if (source) {
            const currentSrc = audio.dataset.viraSrc ?? "";
            if (currentSrc !== source) {
                // Switching between a song and its video keeps the place; anything else starts over.
                const samePlay =
                    currentSrc &&
                    audio.dataset.viraTrack === track.id &&
                    !audio.ended;
                // A video can run longer than its song, so a place past the song's end starts it over.
                const pastEnd =
                    !activeVideo &&
                    track.duration > 0 &&
                    audio.currentTime > track.duration - 2;
                // A song picked up from another device or the last session starts where it was left.
                const startAt =
                    startAtRef.current?.id === track.id
                        ? startAtRef.current.at
                        : 0;
                startAtRef.current = null;
                const resumeAt =
                    samePlay && !pastEnd ? audio.currentTime : startAt;
                audio.dataset.viraSrc = source;
                audio.dataset.viraTrack = track.id;
                audio.src = source;
                audio.load();
                audio.currentTime = resumeAt;
                setCurrentTime(resumeAt);
                setDuration(track.duration || 0);
            }
            if (isPlaying) {
                const p = audio.play();
                if (p && typeof p.catch === "function")
                    p.catch(() => {
                        /* autoplay/resolve race */
                    });
            } else {
                audio.pause();
            }
        } else {
            // No playable source yet (resolving) - keep audio idle.
            audio.pause();
            if (audio.dataset.viraSrc) {
                delete audio.dataset.viraSrc;
                audio.removeAttribute("src");
                audio.load();
            }
            setDuration(track.duration || 0);
        }
    }, [currentIndex, queue, isPlaying, activeVideo]);

    // Simulated progress for tracks with no real audio source (mock tracks only).
    useEffect(() => {
        const track = queue[currentIndex];
        if (!track || track.source || !isPlaying) return;
        // If it looks like a resolvable remote track, wait for resolver instead of fake-playing.
        if (
            track.provider === "spotify" ||
            track.provider === "spotify-import" ||
            track.sourceUrl ||
            track.id.startsWith("lavalink:") ||
            track.id.startsWith("spotifyimport:")
        )
            return;
        const id = window.setInterval(() => {
            if (track.duration > 0 && getTime() >= track.duration) {
                window.clearInterval(id);
                setCurrentTime(0);
                advanceNextTrackRef.current("ended");
            } else setCurrentTime(getTime() + 0.25);
        }, 250);
        return () => window.clearInterval(id);
    }, [currentIndex, queue, isPlaying]);

    // Discord RPC sync (best-effort)
    useEffect(() => {
        if (!configLoaded) return;
        void setDiscordRpc(
            config.discordRpc && isPlaying,
            currentTrack?.title ?? null,
            currentTrack?.artist ?? null,
            currentTrack?.cover ?? null,
            audioRef.current?.dataset.viraTrack === currentTrack?.id
                ? audioRef.current?.currentTime
                : 0,
        );
    }, [
        config.discordRpc,
        configLoaded,
        isPlaying,
        currentTrack?.title,
        currentTrack?.artist,
        currentTrack?.cover,
    ]);

    useEffect(() => {
        if (!currentTrack?.id) return;
        const id = currentTrack.id;
        const arr = recentlyPlayedRef.current.filter((x) => x !== id);
        arr.push(id);
        recentlyPlayedRef.current = arr.slice(-50);
    }, [currentTrack?.id]);

    const recordPlay = plays.record;
    // Record listening history to backend (best-effort, deduped by track+play state).
    useEffect(() => {
        // Only songs that actually played count, so skipped or broken ones don't fill the history.
        if (!currentTrack || !isPlaying || startedTrackId !== currentTrack.id)
            return;
        const key = `${currentTrack.id}:${currentIndex}`;
        if (historySentRef.current === key) return;
        historySentRef.current = key;
        recordPlay(currentTrack);
        void postListeningHistory({
            id: currentTrack.id,
            title: currentTrack.title,
            artist: currentTrack.artist,
            album: currentTrack.album,
            artwork: currentTrack.cover,
            duration: currentTrack.duration,
            sourceUrl: currentTrack.sourceUrl,
            provider: currentTrack.provider,
        });
    }, [currentTrack, isPlaying, currentIndex, recordPlay, startedTrackId]);

    const playTrackAt = useCallback(
        (index: number) => {
            if (guestBlocked()) return;
            setCurrentIndex(index);
            setCurrentTime(0);
            setIsPlaying(true);
        },
        [guestBlocked],
    );

    const playTrack = useCallback(
        async (track: Track, mode?: "play" | "next" | "queue") => {
            const action = mode ?? config.doubleClickAction;
            if (isGuest() && action !== "play")
                return requestSongsRef.current([track]);
            if (guestBlocked()) return;
            const playable: Track = { ...track, queueSource: "manual" };
            if (action === "play") {
                const q = queueRef.current;
                const cur = currentIndexRef.current;
                setCurrentTime(0);
                setIsPlaying(true);
                if (q[cur]?.id === playable.id) {
                    setQueue(
                        q.map((t, i) =>
                            i === cur
                                ? {
                                      ...t,
                                      ...playable,
                                      source: playable.source ?? t.source,
                                  }
                                : t,
                        ),
                    );
                    return;
                }
                // Keep what was played and what the user queued. Recommendations made for
                // the previous song go, and new ones are fetched for this one.
                const other = (t: Track) => t.id !== playable.id;
                const played = q.slice(0, cur + 1).filter(other);
                const upcoming = q
                    .slice(cur + 1)
                    .filter((t) => other(t) && t.queueSource !== "recommended");
                resetAutofill();
                setQueue([...played, playable, ...upcoming]);
                setCurrentIndex(played.length);
                return;
            }

            setQueue((prev) => {
                const existing = prev.findIndex((t) => t.id === playable.id);
                const recStart = prev.findIndex(
                    (t, i) =>
                        i > currentIndex && t.queueSource === "recommended",
                );
                const manualEnd = recStart === -1 ? prev.length : recStart;

                if (action === "next") {
                    if (existing >= 0) {
                        // If it exists (maybe as recommended), promote/move it to manual next.
                        const next = [...prev];
                        const [item] = next.splice(existing, 1);
                        const baseIndex =
                            existing < Math.min(currentIndex + 1, next.length)
                                ? currentIndex
                                : currentIndex;
                        const insertAt = Math.min(baseIndex + 1, next.length);
                        next.splice(insertAt, 0, {
                            ...item,
                            ...playable,
                            queueSource: "manual",
                        });
                        // adjust currentIndex if we removed before it
                        if (existing < currentIndex)
                            setCurrentIndex((ci) => Math.max(0, ci - 1));
                        return next;
                    }
                    const next = [...prev];
                    const insertAt = Math.min(currentIndex + 1, next.length);
                    next.splice(insertAt, 0, playable);
                    return next;
                }

                // queue (manual end, before recommendations)
                if (existing >= 0) {
                    const next = [...prev];
                    const [item] = next.splice(existing, 1);
                    const adjCurrent =
                        existing < currentIndex
                            ? currentIndex - 1
                            : currentIndex;
                    const recStart2 = next.findIndex(
                        (t, i) =>
                            i > adjCurrent && t.queueSource === "recommended",
                    );
                    const manualEnd2 =
                        recStart2 === -1 ? next.length : recStart2;
                    next.splice(manualEnd2, 0, {
                        ...item,
                        ...playable,
                        queueSource: "manual",
                    });
                    if (existing < currentIndex) setCurrentIndex(adjCurrent);
                    return next;
                }
                const next = [...prev];
                next.splice(manualEnd, 0, playable);
                return next;
            });
        },
        [config.doubleClickAction, currentIndex, resetAutofill, guestBlocked],
    );

    const playTracks = useCallback(
        async (tracks: Track[], startIndex = 0) => {
            if (guestBlocked()) return;
            const list = tracks
                .filter(Boolean)
                .map((t) => ({ ...t, queueSource: "manual" as const }));
            if (list.length === 0) return;
            const safeIndex = Math.max(
                0,
                Math.min(startIndex, list.length - 1),
            );
            resetAutofill();
            setQueue(list);
            setCurrentIndex(safeIndex);
            setCurrentTime(0);
            setIsPlaying(true);
        },
        [resetAutofill, guestBlocked],
    );

    /** Append songs after the ones the user queued, ahead of recommendations. */
    const queueTracks = useCallback((tracks: Track[]) => {
        if (isGuest()) return requestSongsRef.current(tracks);
        setQueue((prev) => {
            const known = new Set(prev.map((t) => t.id));
            const added = tracks
                .filter((t) => !known.has(t.id))
                .map((t) => ({ ...t, queueSource: "manual" as const }));
            const rec = prev.findIndex(
                (t, i) =>
                    i > currentIndexRef.current &&
                    t.queueSource === "recommended",
            );
            const at = rec === -1 ? prev.length : rec;
            return [...prev.slice(0, at), ...added, ...prev.slice(at)];
        });
    }, []);

    /** Songs from friends in the room play after this one, behind any that friends added before. */
    const addFriendsSongs = useCallback((tracks: Track[]) => {
        const q = queueRef.current;
        const cur = q[currentIndexRef.current];
        const songs = tracks.filter(
            (t, i) =>
                t.id !== cur?.id &&
                tracks.findIndex((o) => o.id === t.id) === i,
        );
        if (songs.length === 0) return;
        // A song is in the queue once, so one that's already there moves.
        const rest = q.filter((t) => !songs.some((s) => s.id === t.id));
        const index = Math.max(0, cur ? rest.indexOf(cur) : 0);
        let at = cur ? index + 1 : 0;
        while (rest[at]?.addedBy) at++;
        const next = [
            ...rest.slice(0, at),
            ...songs.map((t) => ({ ...t, queueSource: "manual" as const })),
            ...rest.slice(at),
        ];
        queueRef.current = next;
        currentIndexRef.current = index;
        setQueue(next);
        setCurrentIndex(index);
    }, []);

    const toggleLike = useCallback((track: Track) => {
        setLikedMap((prev) => {
            const next = { ...prev };
            if (next[track.id]) {
                delete next[track.id];
            } else {
                next[track.id] = { ...track, liked: true };
            }
            return next;
        });
    }, []);

    const likedTracks = useMemo(() => Object.values(likedMap), [likedMap]);

    const toggleSmartQueue = useCallback(() => {
        void updateConfig({
            wave: {
                ...configRef.current.wave,
                smartQueue: !(configRef.current.wave.smartQueue ?? true),
            },
        });
    }, [updateConfig]);

    const toggleAutoplay = useCallback(() => {
        void updateConfig({
            wave: {
                ...configRef.current.wave,
                autoplaySimilar: !configRef.current.wave.autoplaySimilar,
            },
        });
    }, [updateConfig]);

    const removeFromQueue = useCallback((index: number) => {
        if (isGuest()) return setNotice("Only the host can change the queue.");
        if (index === currentIndexRef.current) return;
        setQueue((prev) => {
            if (index < 0 || index >= prev.length) return prev;
            const next = prev.filter((_, i) => i !== index);
            if (index < currentIndexRef.current)
                setCurrentIndex((ci) => Math.max(0, ci - 1));
            return next;
        });
    }, []);

    const reorderQueue = useCallback((from: number, to: number) => {
        if (isGuest()) return setNotice("Only the host can change the queue.");
        setQueue((prev) => {
            if (
                from === to ||
                from < 0 ||
                to < 0 ||
                from >= prev.length ||
                to >= prev.length
            )
                return prev;
            if (from === currentIndexRef.current) return prev;
            const next = [...prev];
            const [item] = next.splice(from, 1);
            const adjustedTo = from < to ? to - 1 : to;
            next.splice(adjustedTo, 0, item);
            let ci = currentIndexRef.current;
            if (from < ci && adjustedTo >= ci) ci -= 1;
            else if (from > ci && adjustedTo <= ci) ci += 1;
            if (ci !== currentIndexRef.current) setCurrentIndex(ci);
            return next;
        });
    }, []);

    const promoteRecommendedToManual = useCallback((index: number) => {
        if (isGuest()) return setNotice("Only the host can change the queue.");
        setQueue((prev) => {
            if (index < 0 || index >= prev.length) return prev;
            const next = [...prev];
            const item = next[index];
            if (!item) return prev;
            next.splice(index, 1);
            const adjCur =
                index < currentIndexRef.current
                    ? currentIndexRef.current - 1
                    : currentIndexRef.current;
            const recStart = next.findIndex(
                (t, i) => i > adjCur && t.queueSource === "recommended",
            );
            const manualEnd = recStart === -1 ? next.length : recStart;
            next.splice(manualEnd, 0, { ...item, queueSource: "manual" });
            if (index < currentIndexRef.current) setCurrentIndex(adjCur);
            return next;
        });
    }, []);

    const clearRecommendations = useCallback(() => {
        if (isGuest()) return setNotice("Only the host can change the queue.");
        const base = queueRef.current.filter(
            (t, i) =>
                i <= currentIndexRef.current || t.queueSource !== "recommended",
        );
        queueRef.current = base;
        setQueue(base);
    }, []);

    const refreshRecommendations = useCallback(() => {
        if (isGuest()) return setNotice("Only the host can change the queue.");
        const cur = queueRef.current[currentIndexRef.current];
        const base = queueRef.current.filter(
            (t, i) =>
                i <= currentIndexRef.current || t.queueSource !== "recommended",
        );
        queueRef.current = base;
        setQueue(base);
        resetAutofill();
        if (
            cur &&
            (configRef.current.wave.smartQueue ??
                configRef.current.wave.autoplaySimilar)
        ) {
            void enqueueSimilarTracks(cur, false);
        }
    }, [enqueueSimilarTracks, resetAutofill]);

    const togglePlay = useCallback(() => {
        if (queueRef.current.length === 0) return;
        setIsPlaying((p) => !p);
    }, []);

    const nextTrack = useCallback(() => {
        if (guestBlocked()) return;
        const q = queueRef.current;
        const idx = currentIndexRef.current;
        if (q.length === 0) return;
        if (shuffle) {
            const next = Math.floor(Math.random() * q.length);
            setCurrentIndex(next);
            setCurrentTime(0);
            setIsPlaying(true);
            return;
        }
        const next = idx + 1;
        if (next < q.length) {
            setCurrentIndex(next);
            setCurrentTime(0);
            setIsPlaying(true);
            return;
        }
        if (repeatRef.current === "all" && q.length > 0) {
            setCurrentIndex(0);
            setCurrentTime(0);
            setIsPlaying(true);
            return;
        }
        const cur = q[idx];
        if (cur && configRef.current.wave.autoplaySimilar) {
            void enqueueSimilarTracks(cur, true);
            return;
        }
    }, [shuffle, enqueueSimilarTracks, guestBlocked]);

    const prevTrack = useCallback(() => {
        if (guestBlocked()) return;
        const restart = getTime() > 3;
        setCurrentTime(0);
        if (restart) {
            const audio = audioRef.current;
            if (audio && audio.src) audio.currentTime = 0;
            return;
        }
        setCurrentIndex((idx) => {
            if (queue.length === 0) return 0;
            if (shuffle) return Math.floor(Math.random() * queue.length);
            const prev = idx - 1;
            if (prev >= 0) return prev;
            return repeat === "all" ? queue.length - 1 : 0;
        });
    }, [queue.length, shuffle, repeat, guestBlocked]);

    const seek = useCallback(
        (time: number) => {
            if (guestBlocked()) return;
            const audio = audioRef.current;
            if (audio && audio.src) audio.currentTime = time;
            setCurrentTime(time);
        },
        [guestBlocked],
    );

    useMediaSession({
        track: currentTrack ?? null,
        isPlaying,
        duration,
        onPlay: () => queueRef.current.length > 0 && setIsPlaying(true),
        onPause: () => setIsPlaying(false),
        onNext: nextTrack,
        onPrev: prevTrack,
        onSeek: seek,
    });

    const handleWaveConfigChange = useCallback(
        async (wave: WaveConfig) => {
            const next = { ...config, wave };
            persistConfig(next);
            await applyWaveConfig(wave);
        },
        [config, persistConfig],
    );

    const toggleLyrics = () => {
        closeVideo();
        setShowLyrics((v) => !v);
    };

    // Shared links (vira://…) that open the app.
    const [sharedPlaylist, setSharedPlaylist] = useState<SharedPlaylist | null>(
        null,
    );
    const openLinkRef = useRef<(url: string) => Promise<void>>(async () => {});
    const openedLinkRef = useRef(false);
    /** The Listen together window: closed, open, or open on a room someone was invited to. */
    const [listenOpen, setListenOpen] = useState<boolean | { invite: string }>(
        () => {
            const saved = savedRoom();
            return saved?.role === "guest" ? { invite: saved.code } : false;
        },
    );
    openLinkRef.current = async (url) => {
        const link = parseLink(url);
        if (!link) return setNotice("That link doesn't work in Vira.");
        openedLinkRef.current = true; // a song opened from a link wins over picking up the last one
        try {
            if (link.type === "track")
                await playTrack(await loadSharedTrack(link.id), "play");
            else if (link.type === "listen") setListenOpen({ invite: link.id });
            else setSharedPlaylist(await loadSharedPlaylist(link.id));
        } catch (err) {
            setNotice(
                err instanceof Error ? err.message : "Couldn't open that link.",
            );
        }
    };
    // The web player opens the same links from its own address, like open.vira.wtf/track?id=….
    // It's kept until it has opened, so it survives signing in first.
    useEffect(() => {
        if (isTauri()) return;
        const url = sessionStorage.getItem(PENDING_LINK);
        if (!url) return;
        const timer = window.setTimeout(() => {
            sessionStorage.removeItem(PENDING_LINK);
            void openLinkRef.current(url);
        }, 300);
        return () => window.clearTimeout(timer);
    }, []);
    useEffect(() => {
        if (!isTauri()) return;
        const take = () =>
            invoke<string | null>("take_link")
                .then((url) => (url ? openLinkRef.current(url) : undefined))
                .catch(() => {});
        void take();
        const stop = listen("open-link", () => void take());
        return () => void stop.then((off) => off());
    }, []);

    // Mini player: this window owns the audio and tells the small one what to show.
    const miniOn = config.overlays.miniPlayer;
    const miniLink = useRef<ReturnType<typeof connectMain> | null>(null);
    const miniState: MiniState = {
        track: currentTrack && {
            title: currentTrack.title,
            artist: currentTrack.artist,
            cover: currentTrack.cover,
        },
        isPlaying,
        liked: !!(currentTrack && likedMap[currentTrack.id]),
        currentTime: getTime(),
        duration: duration || currentTrack?.duration || 0,
        volume: config.volume,
        opacity: config.overlays.opacity,
        theme: config.theme,
        accent: config.accent,
    };
    const miniStateRef = useRef(miniState);
    miniStateRef.current = miniState;
    const miniCommandRef = useRef<(c: MiniCommand) => void>(() => {});
    miniCommandRef.current = (c) => {
        if (c.type === "hello")
            miniLink.current?.send({
                ...miniStateRef.current,
                currentTime: getTime(),
            });
        if (c.type === "toggle") togglePlay();
        if (c.type === "next") nextTrack();
        if (c.type === "prev") prevTrack();
        if (c.type === "seek") seek(c.time);
        if (c.type === "volume")
            updateConfig({
                volume: Math.round(clamp(c.volume, 0, 1) * 100) / 100,
            });
        if (c.type === "like" && currentTrack) toggleLike(currentTrack);
        if (c.type === "close")
            updateConfig({
                overlays: { ...config.overlays, miniPlayer: false },
            });
    };
    useEffect(() => {
        const link = connectMain((c) => miniCommandRef.current(c));
        miniLink.current = link;
        return () => link.close();
    }, []);
    useEffect(() => {
        if (configLoaded)
            void setMiniPlayer(miniOn).catch((err) =>
                console.warn("[Vira] Mini player failed:", err),
            );
    }, [configLoaded, miniOn]);
    useEffect(() => () => void setMiniPlayer(false).catch(() => {}), []); // signing out hides it
    useEffect(() => {
        if (!miniOn) return;
        const send = () =>
            miniLink.current?.send({
                ...miniStateRef.current,
                currentTime: getTime(),
            });
        send();
        // Its progress line is short, so once a second is enough. Seeking shows right away.
        let sent = getTime();
        return onTime(() => {
            if (Math.abs(getTime() - sent) < 1) return;
            sent = getTime();
            send();
        });
    }, [
        miniOn,
        currentTrack,
        isPlaying,
        likedMap,
        duration,
        config.volume,
        config.overlays.opacity,
        config.theme,
        config.accent,
    ]);

    type LocalMusicEntry = {
        id: string;
        title: string;
        artist: string;
        album: string;
        duration: number;
        cover?: string | null;
        sourcePath: string;
        fileName: string;
    };

    const localEntryToTrack = useCallback((e: LocalMusicEntry): Track => {
        const src = isTauri() ? convertFileSrc(e.sourcePath) : e.sourcePath;
        return {
            id: e.id,
            title: e.title || e.fileName,
            artist: e.artist || "Local File",
            album: e.album || "Local Files",
            duration: Math.round(e.duration || 0),
            cover: e.cover || "",
            source: src,
        };
    }, []);

    // Load persisted local music library (saved to user's Vira music folder).
    useEffect(() => {
        if (!isTauri()) return;
        let mounted = true;
        void invoke<LocalMusicEntry[]>("list_local_music")
            .then((entries) => {
                if (!mounted || !Array.isArray(entries)) return;
                const tracks = entries.map(localEntryToTrack);
                setLocalTracks(tracks);
            })
            .catch(() => {});
        return () => {
            mounted = false;
        };
    }, [localEntryToTrack]);

    const importLocalFiles = useCallback(
        async (files: FileList | File[]) => {
            const arr = Array.from(files).filter(
                (f) =>
                    f.type.startsWith("audio/") ||
                    /\.(mp3|wav|ogg|flac|m4a|aac|opus)$/i.test(f.name),
            );
            if (arr.length === 0) return;

            const readDuration = (url: string) =>
                new Promise<number>((resolve) => {
                    const a = new Audio();
                    a.preload = "metadata";
                    a.src = url;
                    a.onloadedmetadata = () =>
                        resolve(Number.isFinite(a.duration) ? a.duration : 0);
                    a.onerror = () => resolve(0);
                });

            const newTracks: Track[] = [];
            for (const file of arr) {
                // In Tauri desktop: copy to user's Vira music folder so it persists across restarts.
                if (isTauri()) {
                    try {
                        const tempUrl = URL.createObjectURL(file);
                        const durationSec = await readDuration(tempUrl);
                        URL.revokeObjectURL(tempUrl);
                        // The file itself is the message. As a normal argument it would become text several times its size.
                        const saved = await invoke<LocalMusicEntry>(
                            "import_local_music_file",
                            await file.arrayBuffer(),
                            {
                                headers: {
                                    "x-name": encodeURIComponent(file.name),
                                    "x-duration": String(
                                        Math.round(durationSec) || 0,
                                    ),
                                },
                            },
                        );
                        newTracks.push(localEntryToTrack(saved));
                        continue;
                    } catch {
                        // Fall back to session-only blob URL below.
                    }
                }

                const url = URL.createObjectURL(file);
                const durationSec = await readDuration(url);
                const base = file.name.replace(/\.[^.]+$/, "");
                let artist = "Local File";
                let title = base;
                const parts = base.split(" - ");
                if (parts.length >= 2) {
                    artist = parts[0].trim();
                    title = parts.slice(1).join(" - ").trim();
                }
                newTracks.push({
                    id: uid("local"),
                    title: title || base || "Unknown Track",
                    artist,
                    album: "Local Files",
                    duration: Math.round(durationSec) || 0,
                    cover: "",
                    source: url,
                });
            }

            if (newTracks.length === 0) return;
            setLocalTracks((prev) => {
                const existingIds = new Set(prev.map((t) => t.id));
                return [
                    ...newTracks.filter((t) => !existingIds.has(t.id)),
                    ...prev,
                ];
            });
        },
        [localEntryToTrack],
    );

    const navigate = useCallback((next: Route) => {
        setOverlay(null);
        setNav(({ stack, at }) => {
            if (JSON.stringify(stack[at]) === JSON.stringify(next))
                return { stack, at };
            const kept = [...stack.slice(0, at + 1), next].slice(-50);
            return { stack: kept, at: kept.length - 1 };
        });
        setShowLyrics(false);
        closeVideo();
    }, []);

    useEffect(() => {
        if (!notice) return;
        const t = window.setTimeout(() => setNotice(null), 4000);
        return () => window.clearTimeout(t);
    }, [notice]);

    // In-app keyboard shortcuts
    const unmutedVolume = useRef(0.5);
    const onShortcut = useRef<(e: KeyboardEvent) => void>(() => {});
    onShortcut.current = (e) => {
        const target = e.target as HTMLElement;
        if (
            e.defaultPrevented ||
            target.closest?.(
                'input:not([type="range"]), textarea, select, [contenteditable="true"]',
            )
        )
            return;
        if (document.querySelector('[role="dialog"]')) return;
        const id = matchShortcut(e);
        if (!id) return;
        // Leave the keyboard's own use of focused controls alone.
        if (target.matches?.('input[type="range"]') && /^Arrow/.test(e.key))
            return;
        if (e.key === " " && target.closest?.("button:focus-visible")) return;
        e.preventDefault();
        const volume = config.volume;
        if (id === "volup" || id === "voldown") {
            if (e.repeat && !config.volumeHold) return;
            const step =
                id === "volup" ? config.volumeStep : -config.volumeStep;
            updateConfig({
                volume: Math.round(clamp(volume + step, 0, 1) * 100) / 100,
            });
            return;
        }
        if (id === "forward")
            return seek(
                clamp(
                    getTime() + 5,
                    0,
                    duration || currentTrack?.duration || 0,
                ),
            );
        if (id === "backward") return seek(Math.max(0, getTime() - 5));
        if (e.repeat) return;
        if (id === "playpause") togglePlay();
        if (id === "next") nextTrack();
        if (id === "prev") prevTrack();
        if (id === "mute") {
            if (volume > 0) unmutedVolume.current = volume;
            updateConfig({ volume: volume > 0 ? 0 : unmutedVolume.current });
        }
        if (id === "search" || id === "settings") setOverlay(id);
        if (id === "queue") setShowQueue((v) => !v);
        if (id === "lyrics") toggleLyrics();
    };
    useEffect(() => {
        const handler = (e: KeyboardEvent) => onShortcut.current(e);
        window.addEventListener("keydown", handler);
        return () => window.removeEventListener("keydown", handler);
    }, []);

    const { playlists, addTrack } = playlistsApi;
    const currentTrackId = currentTrack?.id ?? null;
    // Playing on the person's other devices: shows it, asks before playing in two places, picks up the last song.
    const devices = useDevicePlayback({
        signedIn: !!authUser,
        track: currentTrack,
        isPlaying,
        position: getTime,
        pause: () => setIsPlaying(false),
        notify: setNotice,
        resume: (track, at) => {
            if (openedLinkRef.current) return;
            startAtRef.current = { id: track.id, at };
            setCurrentTime(at); // shows the spot before the song loads
            setQueue([track]);
            setCurrentIndex(0);
            setIsPlaying(false);
        },
    });
    const autoplayOn = config.wave.autoplaySimilar;
    const comingUp = useMemo(
        () =>
            queue
                .slice(currentIndex + 1)
                .filter((t) => autoplayOn || t.queueSource !== "recommended")
                .slice(0, 20),
        [queue, currentIndex, autoplayOn],
    );
    const listening = useListenTogether({
        audioRef,
        track: currentTrack,
        next: upNext,
        upcoming: comingUp,
        addSongs: addFriendsSongs,
        isPlaying,
        setPlaying: (on) => {
            if (on) devices.allowPlayHere();
            setIsPlaying(on);
        },
        show: (track, at, playing) => {
            if (playing) devices.allowPlayHere();
            resetAutofill();
            startAtRef.current = { id: track.id, at };
            setQueue([track]);
            setCurrentIndex(0);
            setCurrentTime(at);
            setIsPlaying(playing);
        },
        prepare: (track) => void resolvePlayableSource(track),
        notify: setNotice,
    });
    const roomRole = listening.room?.role ?? null;
    roomRoleRef.current = roomRole;
    requestSongsRef.current = (tracks) => void listening.request(tracks);
    // Guests see the host's queue instead of their own.
    const roomQueue = useMemo(
        () =>
            roomRole === "guest" && listening.room
                ? [
                      ...(currentTrack ? [currentTrack] : []),
                      ...listening.room.upcoming,
                  ]
                : null,
        [roomRole, listening.room, currentTrack],
    );
    useEffect(() => {
        if (roomRole) closeVideo();
    }, [roomRole]);
    const playHere = useCallback(
        (track: Track, at: number) => {
            devices.allowPlayHere();
            startAtRef.current = { id: track.id, at };
            void playTrack(track, "play");
        },
        [devices, playTrack],
    );

    const actions = useMemo<Actions>(
        () => ({
            play: (track, mode) => void playTrack(track, mode),
            playTracks: (tracks, startIndex) =>
                void playTracks(tracks, startIndex),
            queueTracks,
            isLiked: (track) => !!likedMap[track.id],
            toggleLike,
            playlists,
            addToPlaylist: (id, track) => {
                const name =
                    playlists.find((p) => p.id === id)?.name ?? "playlist";
                addTrack(id, track).then(
                    () => setNotice(`Added to ${name}`),
                    () =>
                        setNotice(
                            `Couldn't add the song to ${name}. Try again.`,
                        ),
                );
            },
            copyLink: (track) => {
                const id = shareId(track);
                if (!id) return;
                navigator.clipboard
                    .writeText(linkFor({ type: "track", id }))
                    .then(
                        () => setNotice("Link copied"),
                        () => setNotice("Couldn't copy the link. Try again."),
                    );
            },
            navigate,
            currentTrackId,
        }),
        [
            playTrack,
            playTracks,
            queueTracks,
            likedMap,
            toggleLike,
            playlists,
            addTrack,
            navigate,
            currentTrackId,
        ],
    );
    const collections = useMemo(
        () => ({
            liked: likedTracks,
            recent: plays.recent,
            local: localTracks,
        }),
        [likedTracks, plays.recent, localTracks],
    );
    const libraryTracks = useMemo(
        () => [
            ...localTracks,
            ...likedTracks,
            ...playlists.flatMap((p) => p.tracks),
        ],
        [localTracks, likedTracks, playlists],
    );
    const pickFiles = useCallback(() => fileRef.current?.click(), []);
    const saveMix = async (mix: Mix) => {
        await playlistsApi.saveCopy({
            name: mix.name,
            description: `Made for you from ${mix.artist} and artists like them.`,
            cover: mix.cover,
            tracks: mix.tracks,
        });
        setNotice(`Saved “${mix.name}” to your Library.`);
    };

    const playerProps: Omit<ComponentProps<typeof PlayerBar>, "variant"> = {
        track: currentTrack,
        isPlaying: isPlaying,
        duration: duration || currentTrack?.duration || 0,
        volume: config.volume,
        shuffle: shuffle,
        repeat: repeat,
        showQueue: showQueue,
        showLyrics: showLyrics,
        miniPlayer: miniOn,
        listeners: listening.room?.people.length ?? 0,
        onListenTogether: () => setListenOpen(true),
        queue: roomQueue ?? queue,
        currentIndex: roomQueue ? 0 : currentIndex,
        liked: !!(currentTrack && likedMap[currentTrack.id]),
        smartQueue: config.wave.smartQueue ?? true,
        autoplay: config.wave.autoplaySimilar,
        onTogglePlay: togglePlay,
        onNext: nextTrack,
        onPrev: prevTrack,
        onSeek: seek,
        onVolumeChange: (v: number) => updateConfig({ volume: v }),
        onToggleShuffle: () => setShuffle((s) => !s),
        onToggleRepeat: () =>
            setRepeat((r) =>
                r === "off" ? "all" : r === "all" ? "one" : "off",
            ),
        onToggleQueue: () => setShowQueue((s) => !s),
        onToggleLyrics: toggleLyrics,
        video: videoState,
        onToggleVideo: () => void toggleVideo(),
        onPrepareVideo: prepareVideo,
        onToggleMiniPlayer: () =>
            updateConfig({
                overlays: { ...config.overlays, miniPlayer: !miniOn },
            }),
        onPlayFromQueue: playTrackAt,
        onToggleLike: () => {
            if (currentTrack) toggleLike(currentTrack);
        },
        onToggleSmartQueue: toggleSmartQueue,
        onToggleAutoplay: toggleAutoplay,
        onClearRecommendations: clearRecommendations,
        onRefreshRecommendations: refreshRecommendations,
        onRemoveFromQueue: removeFromQueue,
        onReorderQueue: reorderQueue,
        onPromoteRecommended: promoteRecommendedToManual,
    };
    const shellProps = {
        route,
        overlay,
        config,
        playlists,
        initial: profile.initial,
        avatar: profile.avatar,
        canBack: nav.at > 0,
        canForward: nav.at < nav.stack.length - 1,
        onBack: () => setNav((n) => ({ ...n, at: Math.max(0, n.at - 1) })),
        onForward: () =>
            setNav((n) => ({
                ...n,
                at: Math.min(n.stack.length - 1, n.at + 1),
            })),
        onNavigate: navigate,
        onOpen: setOverlay,
    };
    const pages = (
        <>
            {route.view === "home" && (
                <HomeView
                    config={config}
                    isPlaying={isPlaying && !showLyrics && !activeVideo}
                    localTracks={localTracks}
                    recentTracks={plays.recent}
                    onApplyWaveConfig={handleWaveConfigChange}
                    userId={userId}
                    mixSeeds={plays.mixSeeds}
                    onSaveMix={saveMix}
                />
            )}
            {route.view === "discover" && <DiscoverView seeds={plays.mixSeeds} userId={userId} />}
            {route.view === "library" && (
                <LibraryView
                    playlistsApi={playlistsApi}
                    tracks={collections}
                    onPickFiles={pickFiles}
                />
            )}
            {route.view === "collection" && (
                <CollectionView
                    key={route.id}
                    id={route.id}
                    ownerName={profile.displayName}
                    tracks={collections}
                    playlistsApi={playlistsApi}
                    userId={userId}
                    onSaveMix={saveMix}
                    pinned={config.pinnedPlaylists.includes(route.id)}
                    doubleClickAction={config.doubleClickAction}
                    onTogglePin={() =>
                        updateConfig({
                            pinnedPlaylists: config.pinnedPlaylists.includes(
                                route.id,
                            )
                                ? config.pinnedPlaylists.filter(
                                      (id) => id !== route.id,
                                  )
                                : [...config.pinnedPlaylists, route.id],
                        })
                    }
                    onPickFiles={pickFiles}
                    onOpenSearch={() => setOverlay("search")}
                    onNotice={setNotice}
                />
            )}
            {activeVideo && currentTrack && (
                <VideoPanel
                    key={activeVideo.videoUrl}
                    track={currentTrack}
                    videoUrl={activeVideo.videoUrl}
                    audioRef={audioRef}
                    onError={videoFailed}
                    onClose={closeVideo}
                />
            )}
            {showLyrics && (
                <LyricsPanel
                    track={currentTrack}
                    isPlaying={isPlaying}
                    started={songStarted || !isPlaying}
                    onSeek={seek}
                    onClose={() => setShowLyrics(false)}
                />
            )}
        </>
    );
    const isPhone = useIsPhone();
    // Phones have their own shell, so a custom layout only applies on larger screens.
    const custom = useCustomLayout();
    const customOn = custom.on && !isPhone;
    const base = customOn ? "scratch" : config.layout;
  // From scratch has its own shell; inside the pages it looks like Classic.
  const layout = base === "scratch" ? "classic" : base;
    const [editLayout, setEditLayout] = useState(false);
    useEffect(() => applyLayoutToDocument(base), [base, configLoaded]);
    useEffect(() => {
      applyCustomLayout(customOn ? custom.css : null, custom.picture);
      return () => applyCustomLayout(null, null);
    }, [customOn, custom.css, custom.picture]);
    useEffect(() => {
      if (!customOn) return;
      const onKey = (e: KeyboardEvent) => {
        if (!isOffShortcut(e)) return;
        e.preventDefault();
        e.stopPropagation();
        setCustomLayout({ on: false });
        setEditLayout(false);
        setNotice("Your layout is off. Turn it on again in Settings, under Appearance.");
      };
      window.addEventListener("keydown", onKey, true);
      return () => window.removeEventListener("keydown", onKey, true);
    }, [customOn]);
    // "Listening on Desktop app" with a Play here button, while another device plays and this one doesn't.
    const remoteBanner =
        devices.remote &&
        !isPlaying &&
        !devices.askSwitch &&
        roomRole !== "guest" ? (
            <div
                role="status"
                className={cn(
                    isPhone
                        ? "flex w-full"
                        : "vira-device-banner fixed z-[94] bottom-[136px] left-1/2 -translate-x-1/2 flex",
                    "items-center gap-3 rounded-xl bg-[#1b1b1e] text-white text-[13px] pl-2 pr-2 py-2 shadow-lg max-w-[min(560px,calc(100vw-32px))]",
                )}
            >
                {devices.remote.track.cover ? (
                    <img
                        src={devices.remote.track.cover}
                        alt=""
                        className="w-9 h-9 rounded-md object-cover shrink-0"
                    />
                ) : (
                    <MonitorSpeaker size={18} className="mx-2 shrink-0" />
                )}
                <span className="min-w-0 flex-1">
                    <span className="block text-[11px] text-white/60">
                        Listening on {devices.remote.deviceName}
                    </span>
                    <span className="block font-medium truncate">
                        {devices.remote.track.title} ·{" "}
                        {devices.remote.track.artist}
                    </span>
                    <RemoteProgress remote={devices.remote} dark />
                </span>
                <button
                    onClick={() =>
                        devices.remote &&
                        playHere(
                            devices.remote.track,
                            remoteTime(devices.remote),
                        )
                    }
                    className="shrink-0 rounded-lg bg-white text-[#1b1b1e] font-semibold px-3 py-1.5 hover:bg-white/90"
                >
                    Play here
                </button>
            </div>
        ) : null;

    return (
        <LayoutContext.Provider value={layout}>
            <ActionsProvider value={actions}>
                {config.holiday !== false && isHolidaySeason() && (
                    <Holiday reducedMotion={config.reducedMotion} />
                )}
                <ArtistBrowser>
                    <TrackMenuHost />
                    {isPhone ? (
                        <MobileShell
                            layout={layout}
                            route={route}
                            overlay={overlay}
                            initial={profile.initial}
                            avatar={profile.avatar}
                            player={playerProps}
                            onNavigate={navigate}
                            onOpen={setOverlay}
                            banner={remoteBanner}
                        >
                            {pages}
                        </MobileShell>
                    ) : base === "scratch" ? (
        <FreeShell {...shellProps} name={profile.displayName} player={<PlayerBar {...playerProps} variant="free" />}>
          {pages}
        </FreeShell>
      ) : layout === "studio" ? (
                        <div className="vira-app h-full w-full bg-app text-primary flex flex-col overflow-hidden">
                            <div className="flex-1 min-h-0 flex">
                                <StudioSidebar
                                    {...shellProps}
                                    name={profile.displayName}
                                />
                                <div className="vira-content flex-1 min-w-0 flex flex-col bg-panel">
                                    <PlayerBar {...playerProps} variant="lcd" />
                                    <main className="vira-page flex-1 min-h-0 overflow-hidden relative">
                                        {pages}
                                    </main>
                                </div>
                            </div>
                        </div>
                    ) : layout === "float" ? (
                        <div className="vira-app h-full w-full bg-app text-primary flex flex-col overflow-hidden relative">
                            <div
                                aria-hidden="true"
                                className="vira-glow absolute inset-x-0 top-0 h-[420px] pointer-events-none"
                                style={{
                                    background:
                                        "radial-gradient(45% 70% at 25% 0%, color-mix(in srgb, var(--accent-strong) 30%, transparent), transparent), radial-gradient(35% 60% at 85% 0%, color-mix(in srgb, var(--accent) 22%, transparent), transparent)",
                                }}
                            />
                            <FloatNav {...shellProps} />
                            <main className="vira-page flex-1 min-h-0 relative overflow-hidden pb-[96px]">
                                <div className="relative h-full">{pages}</div>
                            </main>
                            <PlayerBar {...playerProps} variant="float" />
                        </div>
                    ) : (
                        <div className="vira-app h-full w-full bg-app text-primary flex overflow-hidden">
                            <div className="vira-content flex-1 min-w-0 flex flex-col">
                                <ClassicNav {...shellProps} />
                                <main className="vira-page flex-1 min-h-0 overflow-hidden relative">
                                    {pages}
                                </main>
                                <Shelf {...shellProps} />
                            </div>
                            <PlayerBar {...playerProps} variant="deck" />
                        </div>
                    )}

                    <input
                        ref={fileRef}
                        type="file"
                        accept="audio/*,.mp3,.wav,.flac,.m4a,.aac,.ogg,.opus"
                        multiple
                        className="hidden"
                        onChange={async (e) => {
                            const input = e.currentTarget;
                            if (!input.files?.length) return;
                            await importLocalFiles(input.files);
                            input.value = "";
                            navigate({ view: "collection", id: "local" });
                        }}
                    />
                    {sharedPlaylist && (
                        <SharedPlaylistModal
                            playlist={sharedPlaylist}
                            onClose={() => setSharedPlaylist(null)}
                            onSave={async () => {
                                try {
                                    const id =
                                        await playlistsApi.saveCopy(
                                            sharedPlaylist,
                                        );
                                    setSharedPlaylist(null);
                                    navigate({ view: "collection", id });
                                } catch {
                                    setNotice(
                                        "Couldn't save the playlist. Try again.",
                                    );
                                }
                            }}
                        />
                    )}
                    {overlay === "search" && (
                        <SearchOverlay
                            recentSearches={config.recentSearches}
                            onRecentSearchesChange={(recentSearches) =>
                                updateConfig({ recentSearches })
                            }
                            libraryTracks={libraryTracks}
                            onClose={() => setOverlay(null)}
                        />
                    )}
                    {overlay === "settings" && (
                        <SettingsModal
                            onEditLayout={() => {
                              setOverlay(null);
                              setEditLayout(true);
                            }}
                            startAt={toAccount ? "account" : undefined}
                            onUser={onUser}
                            config={config}
                            authUser={authUser}
                            profile={profile}
                            playCount={plays.recent.length}
                            onClearHistory={plays.clear}
                            onLogout={onLogout}
                            onUpdateConfig={updateConfig}
                            onNotice={setNotice}
                            onClose={() => {
                                setOverlay(null);
                                setToAccount(false);
                            }}
                        />
                    )}
                    {overlay === "profile" && (
                        <ProfileModal
                            profile={profile}
                            plays={plays}
                            pinnedPlaylists={config.pinnedPlaylists}
                            nowPlaying={isPlaying ? currentTrack : null}
                            onClose={() => setOverlay(null)}
                        />
                    )}
                    {!isPhone && remoteBanner}
      {editLayout && customOn && <LayoutEditor onClose={() => setEditLayout(false)} />}
                    {listenOpen && (
                        <ListenModal
                            room={listening.room}
                            invite={
                                typeof listenOpen === "object"
                                    ? listenOpen.invite
                                    : null
                            }
                            onStart={listening.start}
                            onJoin={listening.join}
                            onLeave={listening.leave}
                            onSetOpen={listening.setOpen}
                            onClose={() => setListenOpen(false)}
                        />
                    )}
                    {authUser?.hasPassword === false &&
                        !passwordLater &&
                        !overlay &&
                        !devices.askSwitch &&
                        !listenOpen && (
                            <Backdrop
                                onClose={() => setPasswordLater(true)}
                                label="Set a password"
                                className="items-center justify-center p-6"
                            >
                                <div className="relative w-full max-w-[380px] rounded-2xl bg-surface p-5 shadow-dialog animate-scale-in">
                                    <h2 className="text-[17px] font-semibold tracking-[-0.02em]">
                                        Set a password
                                    </h2>
                                    <p className="text-[13px] leading-5 text-muted mt-1.5">
                                        You sign in with{" "}
                                        {authUser.provider === "discord"
                                            ? "Discord"
                                            : "Google"}
                                        . Your account needs its own password
                                        too, so you can still get in if you lose
                                        that.
                                    </p>
                                    <div className="flex justify-end gap-2 mt-5">
                                        <button
                                            onClick={() =>
                                                setPasswordLater(true)
                                            }
                                            className="btn"
                                        >
                                            Later
                                        </button>
                                        <button
                                            autoFocus
                                            onClick={() => {
                                                setPasswordLater(true);
                                                setToAccount(true);
                                                setOverlay("settings");
                                            }}
                                            className="btn btn-accent"
                                        >
                                            Open account settings
                                        </button>
                                    </div>
                                </div>
                            </Backdrop>
                        )}
                    {devices.askSwitch && (
                        <Backdrop
                            onClose={devices.dismissSwitch}
                            label="Switch device"
                            className="items-center justify-center p-6"
                        >
                            <div className="w-full max-w-[380px] rounded-2xl bg-surface p-5 shadow-dialog animate-scale-in">
                                <div className="flex items-center gap-3">
                                    <MonitorSpeaker
                                        size={20}
                                        className="text-accent shrink-0"
                                    />
                                    <h2 className="text-[17px] font-semibold tracking-[-0.02em]">
                                        You're listening on{" "}
                                        {devices.askSwitch.deviceName}
                                    </h2>
                                </div>
                                <div className="flex items-center gap-3 mt-4 rounded-xl bg-elevated p-2.5">
                                    {devices.askSwitch.track.cover ? (
                                        <img
                                            src={devices.askSwitch.track.cover}
                                            alt=""
                                            className="w-11 h-11 rounded-md object-cover shrink-0"
                                        />
                                    ) : null}
                                    <span className="min-w-0 flex-1">
                                        <span className="block text-[13px] font-medium truncate">
                                            {devices.askSwitch.track.title}
                                        </span>
                                        <span className="block text-[12px] text-muted truncate">
                                            {devices.askSwitch.track.artist}
                                        </span>
                                        <RemoteProgress
                                            remote={devices.askSwitch}
                                        />
                                    </span>
                                </div>
                                <p className="text-[13px] text-muted mt-3">
                                    Switch to this device? It will stop playing
                                    there.
                                </p>
                                <div className="flex justify-end gap-2 mt-5">
                                    <button
                                        onClick={devices.dismissSwitch}
                                        className="btn"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        autoFocus
                                        onClick={() => {
                                            const from = devices.askSwitch;
                                            devices.allowPlayHere();
                                            // Same song: carry on from where the other device was.
                                            if (
                                                from &&
                                                currentTrack?.id ===
                                                    from.track.id
                                            ) {
                                                const at = Math.max(
                                                    0,
                                                    remoteTime(from) - 0.5,
                                                );
                                                startAtRef.current = {
                                                    id: from.track.id,
                                                    at,
                                                }; // if the song hasn't loaded yet
                                                seek(at); // if it has
                                            }
                                            setIsPlaying(true);
                                        }}
                                        className="btn btn-accent"
                                    >
                                        Switch to this device
                                    </button>
                                </div>
                            </div>
                        </Backdrop>
                    )}
                    {notice && (
                        <div
                            role="status"
                            className="vira-notice fixed z-[95] bottom-24 left-1/2 -translate-x-1/2 rounded-xl bg-[#1b1b1e] text-white text-[13px] font-medium px-4 py-2.5 shadow-lg"
                        >
                            {notice}
                        </div>
                    )}
                </ArtistBrowser>
            </ActionsProvider>
        </LayoutContext.Provider>
    );
}
