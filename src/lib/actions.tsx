import { createContext, useContext } from "react";
import type { Route, Track } from "@/types";
import type { PlaylistUi } from "@/lib/usePlaylists";

/** Things any track list can do, so they don't have to be passed through every view. */
export interface Actions {
    play: (track: Track, mode?: "play" | "next" | "queue") => void;
    playTracks: (tracks: Track[], startIndex?: number) => void;
    queueTracks: (tracks: Track[]) => void;
    isLiked: (track: Track) => boolean;
    toggleLike: (track: Track) => void;
    playlists: PlaylistUi[];
    addToPlaylist: (playlistId: string, track: Track) => void;
    copyLink: (track: Track) => void;
    navigate: (route: Route) => void;
    currentTrackId: string | null;
}

const ActionsContext = createContext<Actions | null>(null);
export const ActionsProvider = ActionsContext.Provider;

export function useActions(): Actions {
    const ctx = useContext(ActionsContext);
    if (!ctx) throw new Error("useActions needs an ActionsProvider");
    return ctx;
}
