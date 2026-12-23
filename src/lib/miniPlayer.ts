import type { AccentId, ThemeMode } from "@/types";

/** What the main window shows in the mini player. Audio always plays in the main window. */
export type MiniState = {
    track: { title: string; artist: string; cover: string } | null;
    isPlaying: boolean;
    liked: boolean;
    currentTime: number;
    duration: number;
    volume: number; // 0 to 1
    opacity: number;
    theme: ThemeMode;
    accent: AccentId;
};

export type MiniCommand =
    | { type: "hello" } // the mini player opened and needs the current state
    | { type: "toggle" | "next" | "prev" | "like" | "close" }
    | { type: "seek"; time: number }
    | { type: "volume"; volume: number };

type Message =
    | { to: "mini"; state: MiniState }
    | { to: "main"; command: MiniCommand };

const channel = () => new BroadcastChannel("vira.mini");

export function connectMain(onCommand: (c: MiniCommand) => void) {
    const ch = channel();
    ch.onmessage = (e: MessageEvent<Message>) => {
        if (e.data.to === "main") onCommand(e.data.command);
    };
    return {
        send: (state: MiniState) =>
            ch.postMessage({ to: "mini", state } satisfies Message),
        close: () => ch.close(),
    };
}

export function connectMini(onState: (s: MiniState) => void) {
    const ch = channel();
    ch.onmessage = (e: MessageEvent<Message>) => {
        if (e.data.to === "mini") onState(e.data.state);
    };
    return {
        send: (command: MiniCommand) =>
            ch.postMessage({ to: "main", command } satisfies Message),
        close: () => ch.close(),
    };
}
