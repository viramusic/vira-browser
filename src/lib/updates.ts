import { invoke } from "@tauri-apps/api/core";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { useSyncExternalStore } from "react";
import { isTauri } from "@/lib/utils";

/** Shared by the popup and the button in Settings. */
export type UpdateState = {
  status: "idle" | "checking" | "latest" | "checkFailed" | "available" | "downloading" | "restarting" | "failed";
  update: Update | null;
  percent: number | null;
  /** The popup was closed. It comes back at the next start, or from Settings. */
  hidden: boolean;
};

let state: UpdateState = { status: "idle", update: null, percent: null, hidden: false };
const listeners = new Set<() => void>();
const set = (patch: Partial<UpdateState>) => {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useUpdates = () => useSyncExternalStore(subscribe, () => state);
export const hideUpdate = () => set({ hidden: true });

/** `asked` is when the user pressed the button, and so wants an answer either way. */
export async function checkForUpdates(asked: boolean) {
  if (!isTauri() || state.status === "checking" || state.status === "downloading" || state.status === "restarting") return;
  if (state.update) {
    if (asked) set({ hidden: false });
    return;
  }
  if (asked) set({ status: "checking" });
  try {
    const update = await check({ timeout: 20_000 });
    if (update) set({ status: "available", update, hidden: false });
    else set({ status: "latest" });
  } catch (err) {
    console.warn("[Vira] Update check failed:", err);
    if (asked) set({ status: "checkFailed" });
  }
}

export async function installUpdate() {
  const { update } = state;
  if (!update || state.status === "downloading" || state.status === "restarting") return;
  try {
    let size = 0;
    let done = 0;
    set({ status: "downloading", percent: null, hidden: false });
    await update.download((event) => {
      if (event.event === "Started") size = event.data.contentLength ?? 0;
      if (event.event !== "Progress") return;
      done += event.data.chunkLength;
      const percent = size ? Math.min(100, Math.round((done / size) * 100)) : null;
      if (percent !== state.percent) set({ percent });
    });
    set({ status: "restarting" });
    await invoke("stop_media_server"); // its files are about to be replaced
    await update.install(); // closes Vira; the installer opens the new version
  } catch (err) {
    console.warn("[Vira] Update failed:", err);
    set({ status: "failed" });
  }
}
