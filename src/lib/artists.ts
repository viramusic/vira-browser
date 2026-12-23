const PLACEHOLDER_ARTIST = /^(unknown( artist)?|local file|various artists)$/i;
const NOT_AN_ARTIST = /^(?:vevo|topic|official|music|video|audio|lyrics?)$/i;
const PART_TITLE =
    /^(?:part|pt\.?|chapter|episode|ep\.?|track|disc|vol\.?|volume|side|act|scene)\b/i;
const CHANNEL_HINT =
    /\b(?:vevo|topic|official|records?|entertainment|music|media|tv|channel|label|studio|network|sound)\b/i;
const TITLE_EXTRA =
    /^(?:live|remix|remaster(?:ed)?|version|edit|mix|acoustic|instrumental|cover|sped up|slowed|nightcore|bonus|demo|snippet|teaser|trailer|interlude|intro|outro)\b/i;

const plain = (s: string) =>
    s
        .toLowerCase()
        .normalize("NFKD")
        .replace(/[^\p{L}\p{N}]+/gu, "");

function bareTitle(title: string): string {
    return title
        .replace(
            /[([][^)\]]*\b(official|video|audio|visuali[sz]er|lyrics?|explicit|hd|4k|remaster(?:ed)?)\b[^)\]]*[)\]]/gi,
            " ",
        )
        .replace(/[([]?\b(feat|ft|featuring)\b\.?[^)\]]*[)\]]?/gi, " ")
        .replace(/\p{Extended_Pictographic}/gu, " ")
        .replace(/\s+/g, " ")
        .trim();
}

function artistFromTitle(title: string, artist: string): string {
    const clean = bareTitle(title);
    const dash = clean.match(/^(.+?)\s+[-–—]\s+(.+)$/);
    if (!dash) return "";
    const left = dash[1]!.trim();
    const right = dash[2]!.trim();
    const artistPlain = plain(artist);
    if (!left || !right || left.length > 60 || !artistPlain) return "";
    if (PART_TITLE.test(left)) return "";
    if (TITLE_EXTRA.test(right)) return "";
    if (/^(?:official|music|video|audio|lyrics?|hd|4k|visuali[sz]er)$/i.test(right))
        return "";
    if (plain(right) === artistPlain) return right;
    const leftPlain = plain(left);
    if (!leftPlain) return "";
    if (leftPlain === artistPlain) return left;
    const shorter = Math.min(leftPlain.length, artistPlain.length);
    if (
        shorter >= 4 &&
        (leftPlain.startsWith(artistPlain) ||
            artistPlain.startsWith(leftPlain) ||
            leftPlain.includes(artistPlain) ||
            artistPlain.includes(leftPlain))
    ) {
        return left;
    }
    if (CHANNEL_HINT.test(artist)) return left;
    return "";
}

/**
 * Providers name the same act differently: YouTube adds " - Topic", "VEVO" or "Official"
 * to channels, and video names often have the plain artist before a dash. Return the real name.
 */
export function cleanArtistName(
    name: string | null | undefined,
    title = "",
): string {
    let artist = (name || "").replace(/\s+/g, " ").trim();
    if (!artist) return artist;
    if (PLACEHOLDER_ARTIST.test(artist)) return artist;

    const original = artist;
    for (let i = 0; i < 4; i++) {
        let next = artist
            .replace(/\s*[-–—]\s*Topic$/i, "")
            .replace(
                /\s*[\[(][^)\]]*(?:official|video|audio|lyrics?|visuali[sz]er)[^)\]]*[)\]]$/i,
                "",
            )
            .replace(
                /\s*(?:VEVO|Official(?:\s+(?:Artist\s+)?Channel)?|\s+Official\s+(?:Music|Audio|Video))$/i,
                "",
            );
        if (/[a-z0-9]VEVO$/i.test(next))
            next = next.replace(/VEVO$/i, "");
        next = next.replace(/[\s\-–—]+$/, "").trim();
        if (next === artist) break;
        artist = next;
    }
    if (!artist) artist = original;
    if (NOT_AN_ARTIST.test(artist)) return original;

    const fromTitle =
        artistFromTitle(title, original) || artistFromTitle(title, artist);
    if (fromTitle) artist = fromTitle;

    return artist.replace(/\s+/g, " ").trim() || original;
}

/** Names that contain a comma, "&", "and" or "x" but are one artist, so they aren't split. */
const WHOLE = [
    "tyler, the creator",
    "earth, wind & fire",
    "crosby, stills, nash & young",
    "crosby, stills & nash",
    "simon & garfunkel",
    "hall & oates",
    "daryl hall & john oates",
    "mumford & sons",
    "chase & status",
    "florence + the machine",
    "brooks & dunn",
    "big & rich",
    "dan + shay",
    "she & him",
    "kool & the gang",
    "nico & vinz",
    "sam & dave",
    "peaches & herb",
    "ashford & simpson",
    "ike & tina turner",
    "marina and the diamonds",
    "x ambassadors",
    "malcolm x",
];

const SEPARATORS =
    /\s*(?:,|;|\s&\s|\s\+\s|\sx\s|\s×\s|\sfeat\.?\s|\sft\.?\s|\sfeaturing\s|\swith\s|\svs\.?\s)\s*/i;

/** "Drake, Future & Lil Wayne" → ["Drake", "Future", "Lil Wayne"]. One artist comes back as itself. */
export function splitArtists(name: string): string[] {
    const text = (name || "").trim();
    if (!text) return [];
    // Keep known multi-word names in one piece by swapping them for placeholders first.
    const kept: string[] = [];
    let masked = text;
    for (const whole of WHOLE) {
        const at = masked.toLowerCase().indexOf(whole);
        if (at >= 0) {
            kept.push(masked.slice(at, at + whole.length));
            masked =
                masked.slice(0, at) +
                `\u0000${kept.length - 1}\u0000` +
                masked.slice(at + whole.length);
        }
    }
    const parts = masked
        .split(SEPARATORS)
        .map((p) =>
            p.replace(/\u0000(\d+)\u0000/g, (_, i) => kept[Number(i)]).trim(),
        )
        .filter(Boolean);
    return [...new Set(parts)];
}

/** The first, main artist: the one an artist page or photo should be for. */
export const mainArtist = (name: string) => splitArtists(name)[0] ?? name;
