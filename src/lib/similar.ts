import type { Track } from "@/types";

const MAX_SONG_SECONDS = 15 * 60;

/** The bare song name, so "Drake - God's Plan (Official Audio)" and "God's Plan" count as one song. */
export function songKey(title: string, artist = ""): string {
    const bare = title
        .toLowerCase()
        .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
        .replace(
            /\s[-–—]\s[^-–—]*(remaster|radio edit|single version)[^-–—]*$/,
            " ",
        )
        .replace(/\s(ft|feat|featuring)\b.*$/, " ")
        .trim();
    const plain = (s: string) => s.replace(/[^\p{L}\p{N}]+/gu, "");
    const parts = bare.split(/\s[-–—]\s/);
    // Uploads are named "Artist - Song" or, less often, "Song - Artist".
    const songFirst =
        parts.length > 1 &&
        plain(parts[parts.length - 1]) === plain(artist.toLowerCase());
    return (
        plain(songFirst ? parts[0] : parts.slice(1).join(" ") || bare) ||
        title.toLowerCase().trim()
    );
}

/** Picks songs to recommend after `seed`: nothing already queued or played, and no hour-long compilations. */
export function pickSimilar(
    seed: Track,
    pool: Track[],
    queued: Track[],
    playedIds: string[],
    limit = 12,
): Track[] {
    const ids = new Set([seed.id, ...playedIds, ...queued.map((t) => t.id)]);
    const songs = new Set(
        [seed, ...queued].map((t) => songKey(t.title, t.artist)),
    );
    const picked: Track[] = [];
    for (const t of pool) {
        const key = songKey(t.title, t.artist);
        if (ids.has(t.id) || songs.has(key)) continue;
        if (t.duration > MAX_SONG_SECONDS && seed.duration <= MAX_SONG_SECONDS)
            continue;
        ids.add(t.id);
        songs.add(key);
        picked.push({
            ...t,
            queueSource: "recommended",
            recommendedFromId: seed.id,
        });
        if (picked.length >= limit) break;
    }
    return picked;
}
