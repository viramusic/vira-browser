export type ShortcutId =
    | "playpause"
    | "next"
    | "prev"
    | "forward"
    | "backward"
    | "volup"
    | "voldown"
    | "mute"
    | "search"
    | "queue"
    | "lyrics"
    | "settings";

export const SHORTCUTS: Array<{ id: ShortcutId; label: string; keys: string }> =
    [
        { id: "playpause", label: "Play / Pause", keys: "Space" },
        { id: "next", label: "Next track", keys: "Ctrl + Right" },
        { id: "prev", label: "Previous track", keys: "Ctrl + Left" },
        { id: "forward", label: "Seek forward (+5s)", keys: "Right" },
        { id: "backward", label: "Seek backward (-5s)", keys: "Left" },
        { id: "volup", label: "Volume up", keys: "Up" },
        { id: "voldown", label: "Volume down", keys: "Down" },
        { id: "mute", label: "Mute / Unmute", keys: "M" },
        { id: "search", label: "Search music", keys: "/" },
        { id: "queue", label: "Queue", keys: "Q" },
        { id: "lyrics", label: "Lyrics", keys: "L" },
        { id: "settings", label: "Open settings", keys: "Ctrl + ," },
    ];

const KEY = "vira_shortcuts_v2";
export type ShortcutMap = Record<ShortcutId, string>;

export const defaultShortcuts = () =>
    Object.fromEntries(SHORTCUTS.map((s) => [s.id, s.keys])) as ShortcutMap;

let current: ShortcutMap = (() => {
    try {
        return {
            ...defaultShortcuts(),
            ...JSON.parse(localStorage.getItem(KEY) || "{}"),
        };
    } catch {
        return defaultShortcuts();
    }
})();

export const getShortcuts = () => current;

export function setShortcuts(next: ShortcutMap) {
    current = next;
    localStorage.setItem(KEY, JSON.stringify(next));
}

type KeyLike = Pick<
    KeyboardEvent,
    "key" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey"
>;

/** "Ctrl + Right" style name for a key press, or null while only modifiers are down. */
export function comboOf(e: KeyLike): string | null {
    if (["Control", "Shift", "Alt", "Meta"].includes(e.key)) return null;
    const key =
        e.key === " "
            ? "Space"
            : e.key.length === 1
              ? e.key.toUpperCase()
              : e.key.replace(/^Arrow/, "");
    const parts = [
        (e.ctrlKey || e.metaKey) && "Ctrl",
        e.altKey && "Alt",
        e.shiftKey && "Shift",
        key,
    ];
    return parts.filter(Boolean).join(" + ");
}

export function matchShortcut(e: KeyLike): ShortcutId | null {
    const combo = comboOf(e);
    if (!combo) return null;
    return SHORTCUTS.find((s) => current[s.id] === combo)?.id ?? null;
}
