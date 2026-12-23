import type { Track } from "@/types";

/** What the server says about a video it found but couldn't play. `length` is in milliseconds. */
export type FoundVideo = {
    uri?: string;
    title?: string;
    author?: string;
    length?: number;
};

const words = (s: string) =>
    ` ${s
        .toLowerCase()
        .normalize("NFKD")
        .replace(/\p{M}+/gu, "")
        .replace(/['’.]/g, "")
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim()} `;
const withoutExtras = (s: string) =>
    s
        .replace(/[([]\s*(feat|ft|featuring|with|prod)\b[^)\]]*[)\]]/gi, " ")
        .replace(/\s(feat|ft)\.?\s.*$/i, " ");
const OTHER_VERSION =
    /\b(remix|live|cover|karaoke|instrumental|nightcore|sped up|slowed|reverb|8d|reaction|mashup|acapella|extended|\d+ hours?)\b/g;

/** The id of the video if it's clearly this song. Otherwise null, because skipping beats playing the wrong song. */
export function matchingVideo(
    track: Pick<Track, "title" | "artist" | "duration">,
    video?: FoundVideo | null,
): string | null {
    const id = video?.uri?.match(
        /(?:youtu\.be\/|youtube\.com\/watch\?(?:.*&)?v=)([\w-]{11})/,
    )?.[1];
    if (!id || !video?.title) return null;
    const name = words(video.title);
    const from = `${name}${words(video.author ?? "")}`;
    const title = words(withoutExtras(track.title));
    const artist = words(track.artist.split(/,|&/)[0]!);
    if (!title.trim() || !name.includes(title)) return null;
    // Channels are often written together, such as "DrakeVEVO".
    if (
        !artist.trim() ||
        !(
            from.includes(artist) ||
            words(video.author ?? "")
                .replace(/ /g, "")
                .includes(artist.replace(/ /g, ""))
        )
    )
        return null;
    const asked = words(track.title);
    if (
        [...name.matchAll(OTHER_VERSION)].some(
            ([version]) => !asked.includes(` ${version} `),
        )
    )
        return null;
    // Music videos can have an intro, but a very different length is a different recording.
    if (
        track.duration &&
        video.length &&
        Math.abs(video.length / 1000 - track.duration) > 30
    )
        return null;
    return id;
}
