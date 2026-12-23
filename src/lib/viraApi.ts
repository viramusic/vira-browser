import type { Track } from "@/types";

import { API_ORIGIN, trackCover } from "@/lib/utils";
import { getSession } from "@/lib/auth";
import { cleanArtistName } from "@/lib/artists";

export async function authHeaders(): Promise<Record<string, string>> {
    const session = await getSession();
    const token = session?.token;
    return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function apiFetch<T>(
    path: string,
    init: RequestInit = {},
): Promise<T> {
    const headers = {
        ...(init.headers || {}),
        ...(await authHeaders()),
    } as Record<string, string>;
    const res = await fetch(`${API_ORIGIN}${path}`, { ...init, headers });
    const json = await res.json().catch(() => ({}));
    if (!res.ok)
        throw new Error(
            (json as any)?.error?.message || `Request failed (${res.status})`,
        );
    return json as T;
}

export async function postListeningHistory(track: {
    title: string;
    artist: string;
    album?: string;
    artwork?: string;
    duration?: number;
    sourceUrl?: string;
    provider?: string;
    id?: string;
}) {
    try {
        await apiFetch("/api/v1/history", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                title: track.title,
                artistName: track.artist,
                albumTitle: track.album,
                artwork: track.artwork,
                duration: Math.round(track.duration || 0),
                provider: track.provider,
                providerId: track.id,
                sourceUrl: track.sourceUrl,
                completionPercent: 0,
                playDurationSeconds: 0,
            }),
        });
    } catch {
        // Best-effort; local playback should not break if API/history is unavailable.
    }
}

type ApiTrack = {
    id: string;
    provider?: string;
    title: string;
    artist: string | { name?: string };
    album?: string | { title?: string | null } | null;
    duration?: number;
    artwork?: string | null;
    audio?: {
        previewUrl?: string | null;
        streamUrl?: string | null;
        isPreviewOnly?: boolean;
    } | null;
    playbackUrl?: string | null;
    lavalinkEncoded?: string | null;
    isrc?: string | null;
    sourceUrl?: string | null;
};

export function mapTrack(t: ApiTrack): Track {
    const source =
        t.playbackUrl || t.audio?.streamUrl || t.audio?.previewUrl || undefined;
    const rawArtist =
        typeof t.artist === "string"
            ? t.artist
            : t.artist?.name || "Unknown Artist";
    const artist = cleanArtistName(rawArtist, t.title || "");
    const album =
        typeof t.album === "string"
            ? t.album
            : t.album?.title || "Unknown Album";
    return {
        id: t.id,
        title: t.title || "Untitled",
        artist,
        album,
        duration: Math.round(t.duration || 0),
        cover:
            t.artwork ||
            `https://picsum.photos/seed/${encodeURIComponent(t.id)}/400/400`,
        source,
        sourceUrl: t.sourceUrl || undefined,
        provider: t.provider,
        ...(t.isrc ? { isrc: t.isrc } : {}),
    };
}

export async function searchJamendoTracks(
    query: string,
    limit = 20,
): Promise<Track[]> {
    const q = query.trim();
    if (!q) return [];
    const res = await fetch(
        `${API_ORIGIN}/api/search/tracks?q=${encodeURIComponent(q)}&limit=${limit}`,
    );
    if (!res.ok) throw new Error(`Vira API search failed (${res.status})`);
    const json = (await res.json()) as { items?: ApiTrack[] };
    return (json.items || []).map(mapTrack);
}

/** Songs like the given one, best match first. Falls back to the artist's songs. */
export async function getSimilarTracks(seed: Track): Promise<Track[]> {
    const artist = /^(unknown artist|local file)$/i.test(seed.artist || "")
        ? ""
        : (seed.artist || "").trim();
    const params = new URLSearchParams({ title: seed.title || "", artist });
    if (seed.id) params.set("id", seed.id);
    if (seed.sourceUrl) params.set("sourceUrl", seed.sourceUrl);
    try {
        const res = await fetch(`${API_ORIGIN}/api/v1/similar?${params}`);
        if (res.ok) {
            const json = (await res.json()) as { items?: ApiTrack[] };
            if (json.items?.length) return json.items.map(mapTrack);
        }
    } catch {
        // fall through to the artist search
    }
    return searchJamendoTracks(artist || seed.title, 20);
}

export async function getJamendoTrending(limit = 20): Promise<Track[]> {
    const res = await fetch(`${API_ORIGIN}/api/tracks/trending?limit=${limit}`);
    if (!res.ok) throw new Error(`Vira API trending failed (${res.status})`);
    const json = (await res.json()) as { items?: ApiTrack[] };
    return (json.items || []).map(mapTrack).filter((t) => Boolean(t.source));
}

export type SavedPlaylistSummary = {
    id: string;
    name: string;
    description?: string | null;
    artwork?: string | null;
    trackCount: number;
    isPublic?: boolean;
    createdAt?: string;
    updatedAt?: string;
};

export type SavedPlaylistTrack = {
    id: string;
    title: string;
    artistName: string;
    albumTitle?: string | null;
    artwork?: string | null;
    duration?: number;
    provider?: string | null;
    providerId?: string | null;
    sourceUrl?: string | null;
    metadata?: any;
};

export type SavedPlaylist = SavedPlaylistSummary & {
    items: SavedPlaylistTrack[];
};

const PAGE_URL =
    /(^https?:\/\/([^/]+\.)?(spotify|youtube|soundcloud)\.com\/)|youtu\.be\//i;

function mapSavedTrack(t: SavedPlaylistTrack, index: number): Track {
    return {
        id: t.providerId ? String(t.providerId) : `pl_${t.id || index}`,
        title: t.title || "Untitled",
        artist: cleanArtistName(t.artistName || "Unknown Artist", t.title || ""),
        album: t.albumTitle || "Playlist",
        duration: Math.round(t.duration || 0),
        cover: /^local[_-]/.test(t.providerId || "")
            ? trackCover(t.providerId!, t.artwork)
            : t.artwork ||
              `https://picsum.photos/seed/${encodeURIComponent(t.title || String(index))}/400/400`,
        // Web pages are not audio; leave those to the resolver.
        source:
            t.sourceUrl && !PAGE_URL.test(t.sourceUrl)
                ? t.sourceUrl
                : undefined,
        sourceUrl: t.sourceUrl || undefined,
        provider: t.provider || undefined,
        rowId: t.id,
    };
}

export function mapSavedPlaylistToUi(pl: SavedPlaylist) {
    return {
        id: pl.id,
        name: pl.name,
        // The API tags imported playlists with their source; that tag is not for display.
        description: (pl.description || "").replace(
            /\s*\[source:[^\]]*\]/g,
            "",
        ),
        // No automatic cover from tracks/local files; only explicit playlist artwork.
        cover: pl.artwork || "",
        isPublic: !!pl.isPublic,
        trackCount: pl.items?.length ?? pl.trackCount ?? 0,
        tracks: (pl.items || []).map(mapSavedTrack),
    };
}

/** All playlists, songs included. */
export async function getMyPlaylists(): Promise<SavedPlaylist[]> {
    const json = await apiFetch<{ items: SavedPlaylist[] }>(
        "/api/v1/me/playlists?full=1",
    );
    return json.items || [];
}

export async function saveMyPlaylist(input: {
    name: string;
    description?: string | null;
    artwork?: string | null;
    isPublic?: boolean;
    source?: string | null;
    sourcePlaylistId?: string | null;
    tracks: Array<{
        title: string;
        artistName: string;
        albumTitle?: string | null;
        artwork?: string | null;
        duration?: number;
        provider?: string | null;
        providerId?: string | null;
        sourceUrl?: string | null;
        metadata?: any;
    }>;
}): Promise<SavedPlaylist> {
    const json = await apiFetch<{ playlist: SavedPlaylist }>(
        "/api/v1/me/playlists",
        {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(input),
        },
    );
    return json.playlist;
}

export async function deleteMyPlaylist(id: string): Promise<void> {
    await apiFetch<{ ok: boolean }>(
        `/api/v1/me/playlists/${encodeURIComponent(id)}`,
        { method: "DELETE" },
    );
}

export async function updateMyPlaylist(
    id: string,
    input: {
        name?: string;
        description?: string | null;
        artwork?: string | null;
        isPublic?: boolean;
    },
): Promise<SavedPlaylist> {
    const json = await apiFetch<{ playlist: SavedPlaylist }>(
        `/api/v1/me/playlists/${encodeURIComponent(id)}`,
        {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(input),
        },
    );
    return json.playlist;
}

export async function addTrackToMyPlaylist(
    id: string,
    track: {
        title: string;
        artistName: string;
        albumTitle?: string | null;
        artwork?: string | null;
        duration?: number;
        provider?: string | null;
        providerId?: string | null;
        sourceUrl?: string | null;
        metadata?: any;
    },
): Promise<{ item: any; added: boolean }> {
    return apiFetch<{ item: any; added: boolean }>(
        `/api/v1/me/playlists/${encodeURIComponent(id)}/tracks`,
        {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(track),
        },
    );
}

export async function removeTrackFromMyPlaylist(
    playlistId: string,
    trackId: string,
): Promise<void> {
    await apiFetch<{ ok: boolean }>(
        `/api/v1/me/playlists/${encodeURIComponent(playlistId)}/tracks/${encodeURIComponent(trackId)}`,
        {
            method: "DELETE",
        },
    );
}

export type AppleMusicTrack = {
    index: number;
    title: string;
    artist: string;
    album: string | null;
    artwork: string | null;
    songId: string | null;
    durationMs: number;
    explicit: boolean;
    url: string | null;
};

export type AppleMusicPreview = {
    source: "apple_music" | "soundcloud" | "youtube_music";
    url: string;
    playlistId: string;
    storefront: string;
    title: string;
    creator: string;
    description: string | null;
    artwork: string | null;
    trackCount: number;
    totalDurationMs: number;
    totalDurationLabel: string;
    tracks: AppleMusicTrack[];
    warnings: string[];
    cached?: boolean;
};

export type AppleMusicImportProgress = {
    type: "start" | "progress" | "done";
    total?: number;
    completed?: number;
    matched?: number;
    unmatched?: number;
    title?: string;
    current?: { title: string; artist: string; index: number };
    playlist?: {
        id: string;
        name: string;
        description?: string | null;
        artwork?: string | null;
        trackCount: number;
        source: string;
        sourcePlaylistId: string;
    };
    imported?: number;
    unmatchedTracks?: Array<{ index: number; title: string; artist: string }>;
    warnings?: string[];
};

export async function previewAppleMusicPlaylist(
    url: string,
): Promise<AppleMusicPreview> {
    const res = await fetch(`${API_ORIGIN}/api/import/apple-music`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            ...(await authHeaders()),
        },
        body: JSON.stringify({ url }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok)
        throw new Error(
            (json as any)?.error?.message || `Import failed (${res.status})`,
        );
    return json as AppleMusicPreview;
}

export async function createAppleMusicPlaylist(
    input: { url: string; name?: string },
    onEvent?: (event: AppleMusicImportProgress) => void,
): Promise<AppleMusicImportProgress> {
    const res = await fetch(`${API_ORIGIN}/api/import/apple-music/create`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            ...(await authHeaders()),
        },
        body: JSON.stringify(input),
    });
    if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(
            (json as any)?.error?.message || `Import failed (${res.status})`,
        );
    }
    if (!res.body) throw new Error("Import stream unavailable.");

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let last: AppleMusicImportProgress | null = null;

    while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let nl = buffer.indexOf("\n");
        while (nl >= 0) {
            const line = buffer.slice(0, nl).trim();
            buffer = buffer.slice(nl + 1);
            if (line) {
                try {
                    const evt = JSON.parse(line) as AppleMusicImportProgress;
                    last = evt;
                    onEvent?.(evt);
                } catch {
                    // ignore malformed progress line
                }
            }
            nl = buffer.indexOf("\n");
        }
    }
    // flush tail
    const tail = buffer.trim();
    if (tail) {
        try {
            const evt = JSON.parse(tail) as AppleMusicImportProgress;
            last = evt;
            onEvent?.(evt);
        } catch {}
    }

    if (!last || last.type !== "done") {
        throw new Error("The import did not finish. Please try again.");
    }
    return last;
}

export type OnboardingState = {
    onboardingCompleted: boolean;
    onboardingStep: number;
    onboardingCompletedAt?: string | null;
    musicPreferences?: any;
    settings?: {
        theme?: string;
        accent?: string;
        autoplay?: boolean;
        explicitFilter?: boolean;
        preferredQuality?: string;
        notificationsEnabled?: boolean;
        volume?: number;
    };
};

export async function getOnboardingState(): Promise<OnboardingState> {
    return apiFetch<OnboardingState>("/api/v1/me/onboarding");
}

export async function updateOnboardingState(
    input: Partial<OnboardingState>,
): Promise<OnboardingState> {
    return apiFetch<OnboardingState>("/api/v1/me/onboarding", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
    });
}

export async function importPlaylistFromUrl(
    url: string,
): Promise<{ playlist: any; items: any[]; source?: string }> {
    return apiFetch<{ playlist: any; items: any[]; source?: string }>(
        "/api/v1/import/playlist-url",
        {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url }),
        },
    );
}
