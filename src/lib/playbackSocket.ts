import { getSession } from "@/lib/auth";
import { API_ORIGIN } from "@/lib/utils";

const FIRST_RETRY = 1_000;
const MAX_RETRY = 30_000;
const SIGNED_OUT = 4401;
/** The server pings, but a page can't see that. If a message gets no answer for this long, the connection is dead. */
const ANSWER_MS = 8_000;

interface Handlers {
  /** Connected, or connected again. */
  onReady: (message: any) => void;
  onMessage: (message: any) => void;
}

export type PlaybackSocket = { send: (message: unknown) => boolean; close: () => void };

/** One live connection to the server for playback on this account. Comes back by itself when it drops. */
export function openPlaybackSocket({ onReady, onMessage }: Handlers): PlaybackSocket {
  let ws: WebSocket | null = null;
  let ready = false;
  let closed = false;
  let retry = FIRST_RETRY;
  let retryTimer: number | undefined;
  let answerTimer: number | undefined;

  const drop = (wait: number) => {
    window.clearTimeout(answerTimer);
    if (ws) ws.onopen = ws.onmessage = ws.onclose = null;
    ws?.close();
    ws = null;
    ready = false;
    if (closed) return;
    window.clearTimeout(retryTimer);
    // Not all at the same moment, so a server restart isn't met by everyone at once.
    retryTimer = window.setTimeout(() => void connect(), wait * (0.75 + Math.random() / 2));
  };
  const expectAnswer = () => {
    window.clearTimeout(answerTimer);
    answerTimer = window.setTimeout(() => drop(0), ANSWER_MS);
  };
  const again = () => {
    drop(retry);
    retry = Math.min(retry * 2, MAX_RETRY);
  };
  const connect = async () => {
    window.clearTimeout(retryTimer);
    const token = (await getSession().catch(() => null))?.token;
    if (closed || ws) return;
    if (!token) return again();
    const socket = (ws = new WebSocket(`${API_ORIGIN.replace(/^http/, "ws")}/api/v1/me/playback`));
    window.clearTimeout(answerTimer);
    answerTimer = window.setTimeout(again, ANSWER_MS); // covers connecting too
    socket.onopen = () => socket.send(JSON.stringify({ type: "hello", token }));
    socket.onclose = (e) => (e.code === SIGNED_OUT ? drop(60_000) : again());
    socket.onmessage = (e) => {
      window.clearTimeout(answerTimer);
      let message: any;
      try { message = JSON.parse(String(e.data)); } catch { return; }
      if (message?.type !== "ready") return onMessage(message);
      ready = true;
      retry = FIRST_RETRY;
      onReady(message);
    };
  };
  // Back online or back at the PC: don't sit out the rest of a long wait.
  const wake = () => {
    if (!ws) void connect();
  };
  window.addEventListener("online", wake);
  window.addEventListener("focus", wake);
  void connect();

  return {
    send: (message) => {
      if (!ready || ws?.readyState !== WebSocket.OPEN) return false;
      ws.send(JSON.stringify(message));
      expectAnswer();
      return true;
    },
    close: () => {
      closed = true;
      window.clearTimeout(retryTimer);
      window.removeEventListener("online", wake);
      window.removeEventListener("focus", wake);
      drop(0);
    },
  };
}
