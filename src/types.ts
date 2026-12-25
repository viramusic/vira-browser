export type ThemeMode = "system" | "light" | "dark";
/** How the app is laid out. Classic is the original. */
export type LayoutId = "classic" | "studio" | "float";
export type AccentId =
    | "amber"
    | "ice"
    | "olive"
    | "green"
    | "lime"
    | "blue"
    | "orchid"
    | "teal"
    | "red"
    | "violet";
export type DiscoveryMode = "familiar" | "balanced" | "fresh";
export type DoubleClickAction = "play" | "next" | "queue";
export type AudioQuality = "auto" | "high" | "lossless";

/** Built-in collections. Any other collection id is a playlist id. */
export type BuiltInCollection = "liked" | "recent" | "local";
export type Route =
    | { view: "home" }
    | { view: "library" }
    | { view: "discover" }
    | { view: "collection"; id: string };

export type QueueSource = "manual" | "recommended";

export interface Track {
    id: string;
    title: string;
    artist: string;
    album: string;
    duration: number; // seconds
    cover: string;
    liked?: boolean;
    source?: string; // file path or url (playable audio)
    sourceUrl?: string; // original page/url (e.g. YouTube link)
    provider?: string;
    isrc?: string; // the recording's ID, used to find its exact lyrics
    queueSource?: QueueSource;
    addedBy?: string; // who added it, while listening together
    recommendedFromId?: string;
    rowId?: string; // playlist row id on the server, needed to remove the track
}

export interface Album {
    id: string;
    title: string;
    artist: string;
    cover: string;
    year?: number;
}

export interface Playlist {
    id: string;
    name: string;
    description: string;
    cover: string;
    trackCount: number;
}

export interface WaveConfig {
    style: "auto" | "chill" | "energetic" | "focus" | "melancholic";
    discovery: DiscoveryMode;
    autoplaySimilar: boolean;
    smartQueue: boolean;
}

export interface OverlayConfig {
    miniPlayer: boolean;
    opacity: number; // 0.3 - 1
}

export interface SidebarConfig {
    showRecent: boolean;
    showLocal: boolean;
    pinnedOnly: boolean;
}

export interface AppConfig {
    theme: ThemeMode;
    accent: AccentId;
    reducedMotion: boolean;
    doubleClickAction: DoubleClickAction;
    discordRpc: boolean;
    volume: number; // 0-1
    wave: WaveConfig;
    overlays: OverlayConfig;
    recentSearches: string[];
    sidebar: SidebarConfig;
    pinnedPlaylists: string[];
    volumeStep: number; // 0-1, one press of a volume key
    volumeHold: boolean; // keep changing while the key is held
    audioQuality: AudioQuality;
    layout: LayoutId;
    /** Seconds that one song fades into the next. 0 is off. */
    crossfade: number;
    /** Snow and fairy lights from December 1 to January 6. */
    holiday: boolean;
}

export const DEFAULT_CONFIG: AppConfig = {
    theme: "light",
    accent: "ice",
    reducedMotion: false,
    doubleClickAction: "play",
    discordRpc: false,
    volume: 0.72,
    wave: {
        style: "auto",
        discovery: "balanced",
        autoplaySimilar: true,
        smartQueue: true,
    },
    overlays: {
        miniPlayer: false,
        opacity: 1,
    },
    recentSearches: [],
    sidebar: { showRecent: true, showLocal: true, pinnedOnly: false },
    pinnedPlaylists: [],
    volumeStep: 0.05,
    volumeHold: true,
    audioQuality: "auto",
    crossfade: 0,
    holiday: true,
    layout: "classic",
};
