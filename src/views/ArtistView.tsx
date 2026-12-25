import { mainArtist } from "@/lib/artists";
import ArtistAvatar from "@/components/ArtistAvatar";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ArrowLeft, ChevronRight, Disc3, Play, X } from "lucide-react";
import { AlbumContext, ArtistContext } from "@/components/ArtistLink";
import { Backdrop } from "@/components/Modal";
import TrackArt from "@/components/TrackArt";
import TrackRow from "@/components/TrackRow";
import { useActions } from "@/lib/actions";
import { apiFetch } from "@/lib/viraApi";
import type { CatalogAlbum } from "@/lib/catalog";
import type { Track } from "@/types";

type Artist = { id: number; name: string; image: string };
type Release = {
    id: number;
    title: string;
    cover: string;
    date: string;
    kind: string;
};
type Profile = Artist & {
    top: Track[];
    releases: Release[];
    similar: Artist[];
    partial: boolean;
};
type Page = {
    name: string;
    id?: number;
    profile?: Profile;
    release?: Release;
    all?: boolean;
};
const base = "/v1/catalog/";
const heading = "text-xl font-bold tracking-tight";
const pill =
    "inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-semibold";
const grid = "grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-x-4 gap-y-6";

export default function ArtistBrowser({ children }: { children: ReactNode }) {
    const [stack, setStack] = useState<Page[]>([]);
    const page = stack[stack.length - 1];
    const push = useCallback(
        (next: Page) => setStack((prev) => [...prev, next]),
        [],
    );
    // A combined name such as "Drake, Future" opens the main artist, who has a page.
    const open = useCallback(
        (combined: string, id?: number) =>
            setStack((prev) => {
                const name = id ? combined : mainArtist(combined);
                const current = prev[prev.length - 1];
                // An album opened on its own has no artist page under it to go back to.
                if (
                    current?.name === name &&
                    current.release &&
                    !current.profile
                )
                    return [...prev, { name, id: current.id }];
                if (current?.name === name)
                    return current.release || current.all
                        ? prev.slice(0, -1)
                        : prev;
                return [...prev, { name, id }];
            }),
        [],
    );
    const openAlbum = useCallback(
        (album: CatalogAlbum) =>
            push({
                name: album.artist.name,
                id: album.artist.id,
                release: {
                    id: album.id,
                    title: album.title,
                    cover: album.cover,
                    date: "",
                    kind: album.kind,
                },
            }),
        [push],
    );
    const [error, setError] = useState("");
    const [retry, setRetry] = useState(0);
    useEffect(() => {
        if (!page || page.profile || page.release) return;
        const controller = new AbortController();
        setError("");
        const query = page.id
            ? "id=" + page.id
            : "name=" + encodeURIComponent(page.name);
        apiFetch<Profile>(base + "artist?" + query, {
            signal: controller.signal,
        })
            .then((profile) => {
                if (!controller.signal.aborted)
                    setStack((prev) =>
                        prev[prev.length - 1] === page
                            ? [
                                  ...prev.slice(0, -1),
                                  { name: profile.name, profile },
                              ]
                            : prev,
                    );
            })
            .catch((e) => {
                if (controller.signal.aborted) return;
                // "Santan Dave and Tems" isn't split up front, since bands use "and" too; if it isn't found, try the first one.
                const first =
                    !page.id && page.name.split(/\s+and\s+/i)[0].trim();
                if (first && first !== page.name) {
                    setStack((prev) =>
                        prev[prev.length - 1] === page
                            ? [...prev.slice(0, -1), { name: first }]
                            : prev,
                    );
                } else setError(e.message);
            });
        return () => controller.abort();
    }, [page, retry]);
    const close = () => setStack([]);
    const again = () => {
        setError("");
        setRetry((n) => n + 1);
    };
    return (
        <ArtistContext.Provider value={open}>
            <AlbumContext.Provider value={openAlbum}>
                {children}
            </AlbumContext.Provider>
            {page && (
                <Backdrop
                    onClose={close}
                    label={page.name}
                    className="items-center justify-center sm:p-5 !z-[80]"
                >
                    <div className="vira-artist-page relative flex flex-col bg-panel text-primary w-full max-w-[960px] h-full sm:max-h-[86vh] sm:rounded-2xl overflow-hidden shadow-dialog">
                        <header className="flex items-center gap-3 px-4 py-3 border-b border-subtle pt-[max(12px,env(safe-area-inset-top))]">
                            {stack.length > 1 && (
                                <button
                                    className="icon-btn w-9 h-9"
                                    aria-label="Go back"
                                    onClick={() =>
                                        setStack((s) => s.slice(0, -1))
                                    }
                                >
                                    <ArrowLeft size={19} />
                                </button>
                            )}
                            <span className="flex-1 truncate text-sm font-semibold">
                                {page.name}
                            </span>
                            <button
                                className="icon-btn w-9 h-9"
                                aria-label="Close artist"
                                onClick={close}
                            >
                                <X size={19} />
                            </button>
                        </header>
                        <div
                            key={stack.length}
                            className="flex-1 overflow-y-auto overscroll-contain pb-12"
                        >
                            {page.release ? (
                                <Discography
                                    artist={
                                        page.profile ?? {
                                            name: page.name,
                                            image: "",
                                            releases: [],
                                        }
                                    }
                                    release={page.release}
                                />
                            ) : !page.profile ? (
                                <div
                                    role="status"
                                    className="text-center py-24 text-muted"
                                >
                                    {error || "Loading artist…"}
                                    {error && (
                                        <button
                                            className="block mt-4 mx-auto text-accent"
                                            onClick={again}
                                        >
                                            Try again
                                        </button>
                                    )}
                                </div>
                            ) : page.all ? (
                                <Discography artist={page.profile} />
                            ) : (
                                <Overview
                                    artist={page.profile}
                                    push={push}
                                    retry={() =>
                                        setStack((s) => [
                                            ...s.slice(0, -1),
                                            {
                                                name: page.name,
                                                id: page.profile!.id,
                                            },
                                        ])
                                    }
                                />
                            )}
                        </div>
                    </div>
                </Backdrop>
            )}
        </ArtistContext.Provider>
    );
}

function Songs({ tracks }: { tracks: Track[] }) {
    const { playTracks } = useActions();
    return (
        <>
            {tracks.map((track, i) => (
                <div
                    key={track.id + "-" + i}
                    className="flex items-center gap-1"
                >
                    <span className="w-6 text-right text-muted text-xs tabular-nums">
                        {i + 1}
                    </span>
                    <div className="flex-1 min-w-0">
                        <TrackRow
                            track={track}
                            onPlay={() => playTracks(tracks, i)}
                        />
                    </div>
                </div>
            ))}
        </>
    );
}

function Overview({
    artist,
    push,
    retry,
}: {
    artist: Profile;
    push: (page: Page) => void;
    retry: () => void;
}) {
    const { playTracks } = useActions();
    const [more, setMore] = useState(false);
    const current = { name: artist.name, profile: artist };
    const groups = [
        {
            label: "Albums",
            items: artist.releases.filter((r) => r.kind === "album"),
        },
        {
            label: "Singles & EPs",
            items: artist.releases.filter((r) =>
                ["single", "ep"].includes(r.kind),
            ),
        },
        {
            label: "Other releases",
            items: artist.releases.filter(
                (r) => !["album", "single", "ep"].includes(r.kind),
            ),
        },
    ];
    return (
        <>
            <div className="vira-artist-header relative isolate overflow-hidden flex flex-wrap items-center gap-5 sm:gap-8 p-5 sm:p-9 bg-elevated">
                {artist.image && (
                    <img
                        alt=""
                        src={artist.image}
                        className="absolute inset-0 w-full h-full object-cover blur-3xl opacity-25 -z-10"
                    />
                )}
                <ArtistAvatar
                    name={artist.name}
                    image={artist.image}
                    className="w-24 sm:w-44 text-3xl shadow-lg"
                />
                <div className="flex-1 min-w-[160px]">
                    <p className="text-xs font-semibold uppercase tracking-[0.18em]">
                        Artist
                    </p>
                    <h1 className="vira-artist-name text-3xl sm:text-5xl font-bold tracking-tight break-words mt-2">
                        {artist.name}
                    </h1>
                    <div className="flex flex-wrap gap-2 mt-5">
                        {!!artist.top.length && (
                            <button
                                onClick={() => playTracks(artist.top)}
                                className={pill + " btn-accent"}
                            >
                                <Play size={15} fill="currentColor" />
                                Play top songs
                            </button>
                        )}
                        {!!artist.releases.length && (
                            <button
                                onClick={() => push({ ...current, all: true })}
                                className={pill + " bg-panel hover:underline"}
                            >
                                All songs <ChevronRight size={15} />
                            </button>
                        )}
                    </div>
                </div>
            </div>
            <div className="px-4 sm:px-9 pt-6 space-y-9">
                {artist.partial && (
                    <p className="text-sm text-muted">
                        Some sections couldn't load.{" "}
                        <button className="text-accent" onClick={retry}>
                            Retry
                        </button>
                    </p>
                )}
                {!artist.partial &&
                    !artist.top.length &&
                    !artist.releases.length && (
                        <p>No songs available for this artist.</p>
                    )}
                {!!artist.top.length && (
                    <section>
                        <div className="flex items-center justify-between mb-2">
                            <h2 className={heading}>Top songs</h2>
                            {artist.top.length > 5 && (
                                <button
                                    className="text-sm text-accent"
                                    onClick={() => setMore(!more)}
                                >
                                    {more
                                        ? "Show less"
                                        : "Show all " + artist.top.length}
                                </button>
                            )}
                        </div>
                        <Songs
                            tracks={more ? artist.top : artist.top.slice(0, 5)}
                        />
                    </section>
                )}
                {groups.map((g) =>
                    g.items.length ? (
                        <Releases
                            key={g.label}
                            {...g}
                            select={(release) => push({ ...current, release })}
                        />
                    ) : null,
                )}
                {!!artist.similar.length && (
                    <section>
                        <h2 className={heading + " mb-5"}>Similar artists</h2>
                        <div className="flex gap-5 overflow-x-auto pb-4 snap-x">
                            {artist.similar.map((a) => (
                                <button
                                    key={a.id}
                                    className="group w-28 sm:w-36 shrink-0 snap-start"
                                    onClick={() =>
                                        push({ id: a.id, name: a.name })
                                    }
                                >
                                    <ArtistAvatar
                                        name={a.name}
                                        image={a.image}
                                        className="w-full text-xl"
                                    />
                                    <span className="block truncate text-sm mt-3 font-semibold group-hover:underline">
                                        {a.name}
                                    </span>
                                </button>
                            ))}
                        </div>
                    </section>
                )}
                <p className="text-xs text-muted">Catalog data from Deezer</p>
            </div>
        </>
    );
}

function Releases({
    label,
    items,
    select,
}: {
    label: string;
    items: Release[];
    select: (r: Release) => void;
}) {
    const [expanded, setExpanded] = useState(false);
    return (
        <section>
            <div className="flex items-center justify-between mb-4">
                <h2 className={heading}>
                    {label}{" "}
                    <span className="text-muted text-sm font-normal">
                        {items.length}
                    </span>
                </h2>
                {items.length > 5 && (
                    <button
                        className="text-sm text-accent"
                        onClick={() => setExpanded(!expanded)}
                    >
                        {expanded ? "Show less" : "Show all"}
                    </button>
                )}
            </div>
            <div className={grid}>
                {(expanded ? items : items.slice(0, 5)).map((r) => (
                    <button
                        key={r.id}
                        className="group text-left min-w-0"
                        onClick={() => select(r)}
                        title={r.title}
                    >
                        <TrackArt
                            cover={r.cover}
                            className="w-full aspect-square rounded-xl shadow-soft group-hover:opacity-80"
                        />
                        <span className="block truncate text-sm mt-3 font-medium group-hover:underline">
                            {r.title}
                        </span>
                        <span className="text-xs text-muted capitalize">
                            {[
                                r.date?.slice(0, 4),
                                r.kind === "ep" ? "EP" : r.kind,
                            ]
                                .filter(Boolean)
                                .join(" · ")}
                        </span>
                    </button>
                ))}
            </div>
        </section>
    );
}

function Discography({
    artist,
    release,
}: {
    artist: Pick<Profile, "name" | "image" | "releases">;
    release?: Release;
}) {
    const { playTracks } = useActions();
    const [tracks, setTracks] = useState<Track[]>([]);
    const [cursor, setCursor] = useState(0);
    const [until, setUntil] = useState(8);
    const [failed, setFailed] = useState(false);
    const total = release ? 1 : artist.releases.length;
    const loading = !failed && cursor < Math.min(total, until);
    useEffect(() => {
        if (!loading) return;
        const controller = new AbortController();
        const item = release ?? artist.releases[cursor];
        const timer = window.setTimeout(
            async () => {
                try {
                    const songs = await apiFetch<Track[]>(
                        base + "releases/" + item.id,
                        { signal: controller.signal },
                    );
                    if (controller.signal.aborted) return;
                    setTracks((prev) => {
                        const seen = new Set(prev.map((t) => t.isrc || t.id));
                        const next = songs
                            .filter((t) => {
                                if (release) return true;
                                const id = t.isrc || t.id;
                                if (seen.has(id)) return false;
                                seen.add(id);
                                return true;
                            })
                            .map((t) => ({
                                ...t,
                                album: item.title,
                                cover: item.cover,
                            }));
                        return [...prev, ...next];
                    });
                    setCursor(cursor + 1);
                } catch {
                    if (!controller.signal.aborted) setFailed(true);
                }
            },
            cursor ? 250 : 0,
        );
        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [cursor, artist, release, loading]);
    return (
        <div className="p-4 sm:p-8">
            <div className="flex items-center gap-4 mb-6">
                {release ? (
                    <TrackArt
                        cover={release.cover}
                        className="w-24 sm:w-36 aspect-square rounded-xl"
                    />
                ) : (
                    <ArtistAvatar
                        name={artist.name}
                        image={artist.image}
                        className="w-24 sm:w-36 text-2xl"
                    />
                )}
                <div className="min-w-0">
                    <h2 className="font-bold text-2xl sm:text-3xl break-words">
                        {release?.title || "All songs"}
                    </h2>
                    <p className="text-sm text-muted mt-1">
                        {artist.name} · {tracks.length} songs
                    </p>
                    {!!tracks.length && (
                        <button
                            className={pill + " btn-accent mt-3"}
                            onClick={() => playTracks(tracks)}
                        >
                            <Play size={14} fill="currentColor" />
                            Play {tracks.length}
                        </button>
                    )}
                </div>
            </div>
            <Songs tracks={tracks} />
            <div className="text-center text-muted text-sm mt-6" role="status">
                {!release && (
                    <p className="mb-2">
                        {cursor} of {total} releases loaded
                    </p>
                )}
                {failed ? (
                    <button
                        className="text-accent"
                        onClick={() => setFailed(false)}
                    >
                        Couldn't load release. Retry
                    </button>
                ) : loading ? (
                    "Loading songs…"
                ) : cursor < total ? (
                    <button
                        className={pill + " bg-elevated"}
                        onClick={() => setUntil((n) => n + 8)}
                    >
                        <Disc3 size={16} />
                        Load more songs
                    </button>
                ) : !tracks.length ? (
                    "No tracks available."
                ) : null}
            </div>
        </div>
    );
}
