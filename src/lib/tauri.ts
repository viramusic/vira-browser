import { DEFAULT_CONFIG, type AppConfig, type WaveConfig } from "@/types";
import { isTauri } from "@/lib/utils";

const CONFIG_KEY = "vira_config_v1";

const ACCENTS = ["amber", "ice", "olive", "green", "lime", "blue", "orchid", "teal", "red", "violet"];
const LAYOUTS = ["classic", "studio", "float"];
const LEGACY_ACCENTS: Record<string, AppConfig["accent"]> = { white: "ice", sage: "teal", pink: "orchid" };

/** Fill in anything an older saved config is missing. */
function normalizeConfig(parsed: Partial<AppConfig>): AppConfig {
  const next: AppConfig = {
    ...DEFAULT_CONFIG,
    ...parsed,
    wave: { ...DEFAULT_CONFIG.wave, ...(parsed.wave ?? {}) },
    overlays: { ...DEFAULT_CONFIG.overlays, ...(parsed.overlays ?? {}) },
    sidebar: { ...DEFAULT_CONFIG.sidebar, ...(parsed.sidebar ?? {}) },
  };
  if (!LAYOUTS.includes(next.layout)) next.layout = DEFAULT_CONFIG.layout;
  if (!ACCENTS.includes(next.accent)) next.accent = LEGACY_ACCENTS[next.accent as string] ?? DEFAULT_CONFIG.accent;
  return next;
}

function loadLocalConfig(): AppConfig {
  try {
    return normalizeConfig(JSON.parse(localStorage.getItem(CONFIG_KEY) || "{}") as Partial<AppConfig>);
  } catch {
    return DEFAULT_CONFIG;
  }
}

function saveLocalConfig(config: AppConfig): void {
  localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
}

/** Calls a Tauri command. Only use when `isTauri()` is true. */
export async function invokeTauri<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}

export async function getConfig(): Promise<AppConfig> {
  if (!isTauri()) return loadLocalConfig();
  try {
    return normalizeConfig(await invokeTauri<Partial<AppConfig>>("get_config"));
  } catch {
    return loadLocalConfig();
  }
}

export async function saveConfig(config: AppConfig): Promise<AppConfig> {
  if (!isTauri()) {
    saveLocalConfig(config);
    return config;
  }
  try {
    return await invokeTauri<AppConfig>("save_config", { config });
  } catch {
    saveLocalConfig(config);
    return config;
  }
}

export async function applyWaveConfig(config: WaveConfig): Promise<WaveConfig> {
  if (!isTauri()) return config;
  try {
    return await invokeTauri<WaveConfig>("apply_wave_config", { config });
  } catch {
    return config;
  }
}

export async function setMiniPlayer(visible: boolean): Promise<void> {
  if (isTauri()) return invokeTauri("set_mini_player", { visible });
  // Browser preview: show it in a popup.
  if (visible) window.open("/?window=mini", "vira_mini", "width=340,height=100");
}

export async function showMainWindow(): Promise<void> {
  if (isTauri()) await invokeTauri("show_main_window");
}

export async function setDiscordRpc(
  enabled: boolean,
  trackTitle?: string | null,
  artist?: string | null,
  coverUrl?: string | null,
  position = 0,
): Promise<void> {
  if (!isTauri()) return;
  try {
    await invokeTauri("set_discord_rpc", {
      enabled,
      trackTitle: trackTitle ?? null,
      artist: artist ?? null,
      coverUrl: coverUrl ?? null,
      position,
    });
  } catch (err) {
    // Optional integration: don't break playback/UI, but keep a signal for debugging.
    console.warn("[discord-rpc] failed to update presence", err);
  }
}

export async function windowMinimize(): Promise<void> {
  if (!isTauri()) return;
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  await getCurrentWindow().minimize();
}

export async function windowToggleMaximize(): Promise<void> {
  if (!isTauri()) return;
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  await getCurrentWindow().toggleMaximize();
}

export async function windowClose(): Promise<void> {
  if (!isTauri()) return;
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  await getCurrentWindow().close();
}
