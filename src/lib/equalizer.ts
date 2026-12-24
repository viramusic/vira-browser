import { useSyncExternalStore } from "react";

/**
 * Turns bass, vocals and treble up or down. The sound goes through six filters on its way to the speakers.
 * Nothing is connected until it's first switched on, so with it off songs play straight to the speakers.
 * Saved on this device, because what sounds good depends on the headphones or speakers.
 */

/** The first and last cover everything below and above them; the others a range around them. */
export const BANDS = [
  { hz: 60, label: "60", name: "Sub" },
  { hz: 150, label: "150", name: "Bass" },
  { hz: 400, label: "400", name: "Low mids" },
  { hz: 1000, label: "1K", name: "Mids" },
  { hz: 2400, label: "2.4K", name: "Vocals" },
  { hz: 8000, label: "8K", name: "Treble" },
];
export const MAX_DB = 12;
const WIDTH = 0.9;

export const PRESETS: { name: string; bands: number[] }[] = [
  { name: "Flat", bands: [0, 0, 0, 0, 0, 0] },
  { name: "Bass", bands: [7, 4, 0, 0, 0, 0] },
  { name: "Vocals", bands: [-3, -1, 1, 3, 4, 1] },
  { name: "Treble", bands: [0, 0, 0, 0, 3, 6] },
  { name: "Hip-hop", bands: [6, 3, -1, 0, 1, 3] },
  { name: "Rock", bands: [4, 2, -2, 0, 2, 4] },
  { name: "Electronic", bands: [5, 3, -1, -1, 2, 5] },
];

export type Equalizer = { on: boolean; bands: number[] };
const KEY = "vira.equalizer.v1";
const clean = (n: unknown) => Math.max(-MAX_DB, Math.min(MAX_DB, Math.round((Number(n) || 0) * 2) / 2));

function read(): Equalizer {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "null");
    if (Array.isArray(saved?.bands)) return { on: saved.on === true, bands: BANDS.map((_, i) => clean(saved.bands[i])) };
  } catch {
    // Damaged or blocked storage: start flat.
  }
  return { on: false, bands: BANDS.map(() => 0) };
}

let state = read();
const listeners = new Set<() => void>();
export const getEqualizer = () => state;
export function onEqualizer(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
export const useEqualizer = () => useSyncExternalStore(onEqualizer, getEqualizer);

export function setEqualizer(change: Partial<Equalizer>) {
  const turnedOn = change.on === true && !state.on;
  state = { on: change.on ?? state.on, bands: (change.bands ?? state.bands).map(clean) };
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // It still works until the app closes.
  }
  if (turnedOn) for (const audio of players) if (!audio.paused) connect(audio);
  tune();
  listeners.forEach((l) => l());
}

/** How much louder or quieter a tone comes out, in dB. The same sums the browser's filters do. */
export function loudnessAt(hz: number, bands: number[], rate = 48000): number {
  return bands.reduce((sum, db, i) => {
    if (!db) return sum;
    const A = 10 ** (db / 40);
    const w0 = (2 * Math.PI * BANDS[i].hz) / rate;
    const cos = Math.cos(w0);
    let b: number[], a: number[];
    if (i > 0 && i < BANDS.length - 1) {
      const al = Math.sin(w0) / (2 * WIDTH);
      b = [1 + al * A, -2 * cos, 1 - al * A];
      a = [1 + al / A, -2 * cos, 1 - al / A];
    } else {
      const s = i === 0 ? 1 : -1;
      const k = Math.SQRT2 * Math.sin(w0) * Math.sqrt(A);
      b = [A * (A + 1 - s * (A - 1) * cos + k), s * 2 * A * (A - 1 - s * (A + 1) * cos), A * (A + 1 - s * (A - 1) * cos - k)];
      a = [A + 1 + s * (A - 1) * cos + k, -s * 2 * (A - 1 + s * (A + 1) * cos), A + 1 + s * (A - 1) * cos - k];
    }
    const w = (2 * Math.PI * hz) / rate;
    const size = (c: number[]) => (c[0] + c[1] * Math.cos(w) + c[2] * Math.cos(2 * w)) ** 2 + (c[1] * Math.sin(w) + c[2] * Math.sin(2 * w)) ** 2;
    return sum + 10 * Math.log10(size(b) / size(a));
  }, 0);
}

/** Boosting could push loud songs past what speakers can play, which crackles, so everything is turned down by as much. */
export function headroom(bands: number[]): number {
  let peak = 0;
  for (let hz = 20; hz <= 20000; hz *= 1.08) peak = Math.max(peak, loudnessAt(hz, bands));
  return -peak;
}

type Graph = { ctx: AudioContext; input: GainNode; filters: BiquadFilterNode[] };
let graph: Graph | null = null;
const players = new Set<HTMLAudioElement>();
const connected = new WeakSet<HTMLAudioElement>();
let rest = 0;

function getGraph(): Graph {
  if (graph) return graph;
  const ctx = new AudioContext({ latencyHint: "playback" });
  const input = ctx.createGain();
  const filters = BANDS.map(({ hz }, i) => {
    const f = ctx.createBiquadFilter();
    f.type = i === 0 ? "lowshelf" : i === BANDS.length - 1 ? "highshelf" : "peaking";
    f.frequency.value = hz;
    f.Q.value = WIDTH;
    return f;
  });
  [...filters, ctx.destination].reduce<AudioNode>((from, to) => from.connect(to), input);
  graph = { ctx, input, filters };
  tune(true);
  // Browsers only allow sound after a click or key, and phones can stop it for a call.
  const wake = () => {
    if (ctx.state !== "running" && [...players].some((p) => !p.paused)) void ctx.resume().catch(() => {});
  };
  for (const name of ["pointerdown", "keydown", "touchend"]) window.addEventListener(name, wake, { passive: true });
  document.addEventListener("visibilitychange", wake);
  return graph;
}

function tune(now = false) {
  if (!graph) return;
  const { ctx, input, filters } = graph;
  const bands = state.on ? state.bands : BANDS.map(() => 0);
  // Glides there, because jumps click.
  const set = (p: AudioParam, to: number) => (now ? (p.value = to) : p.setTargetAtTime(to, ctx.currentTime, 0.03));
  set(input.gain, 10 ** (headroom(bands) / 20));
  filters.forEach((f, i) => set(f.gain, bands[i]));
}

function connect(audio: HTMLAudioElement) {
  if (!state.on && !connected.has(audio)) return;
  if (!audio.crossOrigin) return;
  const { ctx, input } = getGraph();
  if (!connected.has(audio)) {
    connected.add(audio);
    ctx.createMediaElementSource(audio).connect(input);
  }
  window.clearTimeout(rest);
  if (ctx.state !== "running") void ctx.resume().catch(() => {});
}

/** Puts a player through the equalizer whenever it's on. Returns a function that lets go of it. */
export function equalize(audio: HTMLAudioElement): () => void {
  players.add(audio);
  // The browser only lets the filters hear songs that were loaded this way. It's set even while the equalizer
  // is off, so switching it on works in the middle of a song.
  audio.crossOrigin = "anonymous";
  // A source that doesn't allow it still plays, just without the equalizer.
  const onError = (e: Event) => {
    if (!audio.crossOrigin || connected.has(audio) || !audio.getAttribute("src")) return;
    e.stopImmediatePropagation();
    const { currentTime, paused } = audio;
    audio.crossOrigin = null;
    audio.load();
    audio.currentTime = currentTime;
    if (!paused) void audio.play().catch(() => {});
  };
  audio.addEventListener("error", onError);
  const onPlay = () => connect(audio);
  // Nothing playing for a while: the filters stop too, so a paused Vira does nothing.
  const onPause = () => {
    window.clearTimeout(rest);
    rest = window.setTimeout(() => {
      if (graph && [...players].every((p) => p.paused)) void graph.ctx.suspend().catch(() => {});
    }, 5000);
  };
  audio.addEventListener("play", onPlay);
  audio.addEventListener("pause", onPause);
  return () => {
    players.delete(audio);
    audio.removeEventListener("error", onError);
    audio.removeEventListener("play", onPlay);
    audio.removeEventListener("pause", onPause);
  };
}
