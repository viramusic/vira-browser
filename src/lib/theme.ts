import type { AccentId, ThemeMode } from "@/types";

export function resolveTheme(mode: ThemeMode): "light" | "dark" {
  if (mode === "light" || mode === "dark") return mode;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function applyThemeToDocument(theme: ThemeMode, accent: AccentId): void {
  const resolved = resolveTheme(theme);
  document.documentElement.dataset.theme = resolved;
  document.documentElement.dataset.accent = accent;
  // Keep meta theme-color-ish in sync for consistency
  document.documentElement.style.colorScheme = resolved;
}

export interface WipeOrigin {
  x: number;
  y: number;
}

/**
 * Apply a theme/accent change with a circular clip-path wipe when supported.
 * Falls back to an instant apply when View Transitions are unavailable or
 * when reduced motion is preferred.
 */
export function applyThemeWithWipe(
  nextTheme: ThemeMode,
  nextAccent: AccentId,
  origin: WipeOrigin | null,
  reducedMotion: boolean,
): void {
  const root = document.documentElement;
  const x = origin?.x ?? window.innerWidth / 2;
  const y = origin?.y ?? window.innerHeight / 2;
  root.style.setProperty("--wipe-x", `${x}px`);
  root.style.setProperty("--wipe-y", `${y}px`);

  const apply = () => applyThemeToDocument(nextTheme, nextAccent);

  const canTransition =
    !reducedMotion &&
    typeof (document as Document & { startViewTransition?: (cb: () => void) => unknown })
      .startViewTransition === "function";

  if (!canTransition) {
    apply();
    return;
  }

  (document as Document & { startViewTransition: (cb: () => void) => void }).startViewTransition(() => {
    apply();
  });
}
