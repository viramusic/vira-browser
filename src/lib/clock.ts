import { useSyncExternalStore } from "react";

/**
 * How far into the song we are. Kept outside React state, because it changes several times a
 * second and only the few parts that show it should redraw, not the whole app.
 */
let time = 0;
const listeners = new Set<() => void>();

export const getTime = () => time;

export function setTime(next: number) {
    if (next === time) return;
    time = next;
    for (const listener of listeners) listener();
}

export function onTime(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
}

export const useTime = () => useSyncExternalStore(onTime, getTime);
