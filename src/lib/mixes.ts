import type { Track } from "@/types";
import { apiFetch, getSimilarTracks, searchJamendoTracks } from "@/lib/viraApi";
import { songKey } from "@/lib/similar";

/** One of the person's most-played artists, with the songs of theirs they play most. */
export type MixSeed = {
    artist: string;
    cover: string;
    plays: number;
    tracks: Track[];
};

export type Mix = {
    id: string;
    name: string;
    artist: string;
    cover: string;
    tracks: Track[];
    builtAt: number;
};

const MIX_SIZE = 30;
const MAX_MIXES = 6;
const KEEP_MS = 24 * 3600_000; // a mix stays the same for a day, then is made fresh

const local = /^local[_-]/;
const tooLong = (t: Track) => t.duration > 15 * 60;
/** Fan re-uploads and video rips: "[HD-CDQ]", "(Official Music Video)", "Lyrics", and the like. */
const junk =
    /official (music )?video|music video|lyric video|\blyrics\b|\[hd|\bcdq\b|\b(slowed|sped up|nightcore|8d audio)\b/i;

/** "DJ Khaled - I'm On One" by DJ Khaled is just "I'm On One". */
function tidy(t: Track): Track {
    const prefix = `${t.artist} - `;
    return t.title.toLowerCase().startsWith(prefix.toLowerCase())
        ? { ...t, title: t.title.slice(prefix.length) }
        : t;
}

/**
 * A mix for one artist: the person's favourite songs by them, more of that artist's songs,
 * and songs like them from similar artists, taken in turn so the mix keeps moving.
 */
export async function buildMix(seed: MixSeed): Promise<Mix> {
    const favourites = seed.tracks.filter((t) => !local.test(t.id));
    const [similarLists, more] = await Promise.all([
        Promise.all(
            favourites
                .slice(0, 3)
                .map((t) => getSimilarTracks(t).catch(() => [] as Track[])),
        ),
        searchJamendoTracks(seed.artist, 20).catch(() => [] as Track[]),
    ]);
    const sameArtist = (t: Track) =>
        t.artist.toLowerCase().includes(seed.artist.toLowerCase());
    const similarAll = similarLists.flat();
    const lanes = [
        favourites,
        more.filter(sameArtist),
        similarAll.filter((t) => !sameArtist(t)),
        similarAll.filter(sameArtist),
    ];

    const seen = new Set<string>();
    const out: Track[] = [];
    const take = (t: Track | undefined) => {
        if (!t || tooLong(t) || junk.test(t.title)) return;
        t = tidy(t);
        const k = songKey(t.title, t.artist);
        if (seen.has(k)) return;
        seen.add(k);
        out.push({ ...t, queueSource: undefined });
    };
    // Pattern per round: a favourite, a similar artist, another song by them, a similar artist.
    const pattern = [0, 2, 1, 2, 3];
    const pos = [0, 0, 0, 0];
    for (let guard = 0; out.length < MIX_SIZE && guard < 400; guard++) {
        const lane = pattern[guard % pattern.length];
        if (lanes.every((l, i) => pos[i] >= l.length)) break;
        take(lanes[lane][pos[lane]++]);
    }
    return {
        id: `mix:${seed.artist.toLowerCase()}`,
        name: `${seed.artist} Mix`,
        artist: seed.artist,
        cover: seed.cover || out.find((t) => t.cover)?.cover || "",
        tracks: out,
        builtAt: Date.now(),
    };
}

const cacheKey = (userId: string | null) =>
    `vira.mixes.v1.${userId ?? "guest"}`;

/** Mixes made in the last day, so Home doesn't rebuild them every visit. */
export function cachedMixes(userId: string | null): Mix[] {
    try {
        const list = JSON.parse(
            localStorage.getItem(cacheKey(userId)) || "[]",
        ) as Mix[];
        return Array.isArray(list)
            ? list.filter(
                  (m) => Date.now() - m.builtAt < KEEP_MS && m.tracks?.length,
              )
            : [];
    } catch {
        return [];
    }
}

export function saveMixes(userId: string | null, mixes: Mix[]) {
    try {
        localStorage.setItem(cacheKey(userId), JSON.stringify(mixes));
    } catch {
        /* full storage: they're just made again */
    }
}

const build = async (seeds: MixSeed[]) =>
    (await Promise.all(seeds.map((s) => buildMix(s).catch(() => null)))).filter(
        (m): m is Mix => !!m && m.tracks.length >= 5,
    );

/** Made and kept on this device only: when signed out, or when the server can't be reached. */
async function localMixes(
    userId: string | null,
    seeds: MixSeed[],
): Promise<Mix[]> {
    const kept = cachedMixes(userId).filter(
        (m) => seeds.length === 0 || seeds.some((s) => s.artist === m.artist),
    );
    const fresh = await build(
        seeds.filter((s) => !kept.some((m) => m.artist === s.artist)),
    );
    return [...kept, ...fresh].slice(0, MAX_MIXES);
}

/** The account's mixes for today. The first device to open Vira makes them; the others get the same ones. */
async function accountMixes(): Promise<Mix[]> {
    const { mixes, seeds } = await apiFetch<{ mixes: Mix[]; seeds: MixSeed[] }>(
        "/api/v1/me/mixes",
    );
    const missing = seeds
        .filter(
            (s) =>
                !mixes.some(
                    (m) => m.artist.toLowerCase() === s.artist.toLowerCase(),
                ),
        )
        .slice(0, MAX_MIXES - mixes.length);
    if (missing.length === 0) return mixes;
    const made = await build(missing);
    if (made.length === 0) return mixes;
    const body = {
        mixes: made.map((m) => ({
            artist: m.artist,
            cover: m.cover,
            tracks: m.tracks.map(
                ({
                    id,
                    title,
                    artist,
                    album,
                    duration,
                    cover,
                    provider,
                    sourceUrl,
                    isrc,
                }) => ({
                    id,
                    title,
                    artist,
                    album,
                    duration,
                    cover,
                    provider,
                    sourceUrl,
                    isrc,
                }),
            ),
        })),
    };
    const saved = await apiFetch<{ mixes: Mix[] }>("/api/v1/me/mixes", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });
    return saved.mixes;
}

const loading = new Map<string, Promise<Mix[]>>();

/** Today's mixes: from the account when signed in, so every device shows the same ones. */
export function loadMixes(
    userId: string | null,
    seeds: MixSeed[],
): Promise<Mix[]> {
    const key = `${userId ?? "guest"}|${seeds.map((s) => s.artist).join("|")}`;
    let job = loading.get(key);
    if (!job) {
        job = (
            userId
                ? accountMixes().catch(() => localMixes(userId, seeds))
                : localMixes(userId, seeds)
        )
            .then((mixes) => {
                // Kept here too, so they show at once next time and a mix's page can open.
                saveMixes(userId, mixes);
                return mixes;
            })
            .finally(() => loading.delete(key));
        loading.set(key, job);
    }
    return job;
}
