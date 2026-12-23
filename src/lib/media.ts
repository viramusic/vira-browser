import { invoke } from "@tauri-apps/api/core";
import { isTauri } from "@/lib/utils";

// The player engine runs on this PC, because YouTube refuses the hosted API. See src-tauri/media.py.
// It starts the first time something needs it, because most songs never do and it takes about 40 MB.
let address: Promise<string> | null = null;
const engine = () =>
    (address ??= invoke<string>("media_server").catch((err) => {
        address = null;
        throw err;
    }));

/** The app has its own engine. A browser preview doesn't, and uses the API. */
export const hasEngine = isTauri;

/** Looks the video up, so it plays right away afterwards. Throws if it can't be played. */
export async function prepare(
    id: string,
    { video = false, fresh = false } = {},
): Promise<string> {
    const ask = async () => {
        const base = await engine();
        const res = await fetch(
            `${base}/ready/${id}?${video ? "video=1&" : ""}${fresh ? "fresh=1" : ""}`,
        );
        if (!res.ok)
            throw new Error((await res.text()) || "This can't be played");
        return base;
    };
    try {
        return await ask();
    } catch (err) {
        if (!(err instanceof TypeError)) throw err; // it answered
        address = null; // it stopped; this starts it again
        return ask();
    }
}

/** A link to the sound of a video the server found but YouTube wouldn't let it play. Undefined if this can't play it either. */
export async function soundOf(
    id: string,
    fresh: boolean,
): Promise<string | undefined> {
    if (!hasEngine()) return undefined;
    const base = await prepare(id, { fresh });
    // A new address after a failure, so the player loads it again.
    return `${base}/audio/${id}${fresh ? `?again=${Date.now()}` : ""}`;
}
