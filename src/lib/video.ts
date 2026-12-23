import type { Track } from "@/types";
import { API_ORIGIN, mediaUrl } from "@/lib/utils";
import { hasEngine, prepare } from "@/lib/media";

export type VideoStreams = { videoUrl: string; audioUrl: string };

/** The id of the song's music video, if it has one. */
export async function findVideo(track: Track): Promise<string | null> {
    const params = new URLSearchParams({
        title: track.title,
        artist: track.artist,
        duration: String(track.duration || 0),
        id: track.id,
    });
    if (track.sourceUrl) params.set("sourceUrl", track.sourceUrl);
    const res = await fetch(`${API_ORIGIN}/api/v1/video?${params}`);
    return res.ok
        ? (((await res.json()) as { video?: { id: string } | null }).video
              ?.id ?? null)
        : null;
}

/** Get the links ready when the user is about to press the button. They're kept for later. */
export const prepareVideo = (videoId: string) =>
    void (
        hasEngine()
            ? prepare(videoId, { video: true })
            : fetch(`${API_ORIGIN}/api/v1/video/${videoId}/stream`)
    ).catch(() => {});

export async function getVideoStreams(
    videoId: string,
    fresh: boolean,
): Promise<VideoStreams> {
    if (hasEngine()) {
        const base = await prepare(videoId, { video: true, fresh }).catch(
            (err) => {
                console.warn("[Vira] Music video:", err);
                throw new Error("This video can't be played right now.");
            },
        );
        const again = fresh ? `?again=${Date.now()}` : "";
        return {
            videoUrl: `${base}/picture/${videoId}${again}`,
            audioUrl: `${base}/sound/${videoId}${again}`,
        };
    }
    const res = await fetch(
        `${API_ORIGIN}/api/v1/video/${videoId}/stream${fresh ? "?fresh=1" : ""}`,
    );
    if (!res.ok) throw new Error("This video can't be played right now.");
    const { audioUrl } = (await res.json()) as { audioUrl: string };
    return {
        audioUrl: mediaUrl(audioUrl),
        videoUrl: `${API_ORIGIN}/api/v1/video/${videoId}/picture`,
    };
}
