import { authHeaders } from "@/lib/viraApi";
import { API_ORIGIN } from "@/lib/utils";

interface Handlers<T> {
    onData: (data: T) => void;
    /** The server said no. Return false to give up; otherwise it tries again. */
    onRefused?: (status: number, message: string) => boolean;
}

/** Listens to a live feed from the API, reconnecting when it drops. Returns how to stop. */
export function liveEvents<T>(
    path: string,
    { onData, onRefused }: Handlers<T>,
): () => void {
    let stopped = false;
    let controller: AbortController | null = null;
    let retry = 2_000;
    const run = async () => {
        while (!stopped) {
            controller = new AbortController();
            try {
                const res = await fetch(`${API_ORIGIN}${path}`, {
                    headers: await authHeaders(),
                    signal: controller.signal,
                });
                if (!res.ok || !res.body) {
                    const message = await res.json().then(
                        (j) => String(j?.error?.message ?? ""),
                        () => "",
                    );
                    if (!stopped && onRefused?.(res.status, message) === false)
                        return;
                    throw new Error(`stream ${res.status}`);
                }
                retry = 2_000;
                const reader = res.body
                    .pipeThrough(new TextDecoderStream())
                    .getReader();
                let buf = "";
                for (;;) {
                    const { value, done } = await reader.read();
                    if (done || stopped) break;
                    buf += value;
                    let cut;
                    while ((cut = buf.indexOf("\n\n")) >= 0) {
                        const block = buf.slice(0, cut);
                        buf = buf.slice(cut + 2);
                        const data = block
                            .split("\n")
                            .filter((l) => l.startsWith("data: "))
                            .map((l) => l.slice(6))
                            .join("");
                        if (!data) continue;
                        let parsed: T;
                        try {
                            parsed = JSON.parse(data) as T;
                        } catch {
                            continue;
                        }
                        onData(parsed);
                    }
                }
            } catch {
                if (stopped) return;
            }
            if (stopped) return;
            // Dropped or refused: try again, waiting longer each time up to a minute.
            await new Promise((r) => setTimeout(r, retry));
            retry = Math.min(retry * 2, 60_000);
        }
    };
    void run();
    return () => {
        stopped = true;
        controller?.abort();
    };
}
