import { useSyncExternalStore } from "react";
import { Pause, Play, SkipForward } from "lucide-react";
import type { Route } from "@/types";
import { cn } from "@/lib/utils";
import { useTime } from "@/lib/clock";
import Avatar from "@/components/Avatar";
import TrackArt from "@/components/TrackArt";
import { GearIcon, HomeIcon, LibraryIcon, SearchIcon } from "@/components/Icons";
import type PlayerBar from "@/components/PlayerBar";
import type { ComponentProps } from "react";

const PHONE = "(max-width: 767px)";

/** True on a phone-sized screen, which gets its own layout whatever layout is picked in Settings. */
export function useIsPhone() {
  return useSyncExternalStore(
    (change) => {
      const mq = window.matchMedia(PHONE);
      mq.addEventListener("change", change);
      return () => mq.removeEventListener("change", change);
    },
    () => window.matchMedia(PHONE).matches,
  );
}

type Overlay = "search" | "settings" | "profile";

interface Props {
  route: Route;
  overlay: Overlay | null;
  initial: string;
  avatar: string | null;
  player: Omit<ComponentProps<typeof PlayerBar>, "variant">;
  onNavigate: (route: Route) => void;
  onOpen: (overlay: Overlay) => void;
  children: React.ReactNode;
}

/** The page, a small player that opens the lyrics, and a tab bar along the bottom, like a phone music app. */
export default function MobileShell({ route, overlay, initial, avatar, player, onNavigate, onOpen, children }: Props) {
  const time = useTime();
  const { track, isPlaying, duration } = player;
  const tab = (label: string, active: boolean, onClick: () => void, icon: React.ReactNode) => (
    <button
      aria-label={label}
      aria-current={active ? "page" : undefined}
      onClick={onClick}
      className={cn("flex-1 flex flex-col items-center gap-0.5 pt-2 pb-1 text-[10.5px] font-medium", active ? "text-primary" : "text-muted")}
    >
      <span className="h-6 flex items-center">{icon}</span>
      {label}
    </button>
  );

  return (
    <div className="h-full w-full bg-app text-primary flex flex-col overflow-hidden">
      <main className="flex-1 min-h-0 overflow-hidden bg-panel relative">{children}</main>

      {track && (
        <div className="relative mx-2 mb-1 mt-1 rounded-xl bg-elevated shadow-lg overflow-hidden">
          <div className="flex items-center gap-3 p-2">
            <button onClick={player.onToggleLyrics} aria-label="Open lyrics" className="flex items-center gap-3 min-w-0 flex-1 text-left">
              <TrackArt cover={track.cover} className="w-10 h-10 rounded-md shrink-0" />
              <span className="min-w-0">
                <span className="block text-[13px] font-semibold truncate">{track.title}</span>
                <span className="block text-[12px] text-muted truncate">{track.artist}</span>
              </span>
            </button>
            <button onClick={player.onTogglePlay} aria-label={isPlaying ? "Pause" : "Play"} className="icon-btn w-10 h-10 shrink-0">
              {isPlaying ? <Pause size={22} fill="currentColor" /> : <Play size={22} fill="currentColor" />}
            </button>
            <button onClick={player.onNext} aria-label="Next" className="icon-btn w-10 h-10 shrink-0">
              <SkipForward size={20} fill="currentColor" />
            </button>
          </div>
          <span aria-hidden="true" className="absolute left-2 right-2 bottom-0 h-[2px] rounded-full bg-[color:var(--border-subtle)]">
            <span className="block h-full rounded-full bg-primary" style={{ width: `${duration > 0 ? Math.min(100, (time / duration) * 100) : 0}%` }} />
          </span>
        </div>
      )}

      <nav aria-label="Main" className="shrink-0 flex border-t border-[color:var(--border-subtle)] pb-[env(safe-area-inset-bottom)]">
        {tab("Home", !overlay && route.view === "home", () => onNavigate({ view: "home" }), <HomeIcon />)}
        {tab("Search", overlay === "search", () => onOpen("search"), <SearchIcon />)}
        {tab("Library", !overlay && route.view !== "home", () => onNavigate({ view: "library" }), <LibraryIcon />)}
        {tab("Settings", overlay === "settings", () => onOpen("settings"), <GearIcon />)}
        {tab(
          "You",
          overlay === "profile",
          () => onOpen("profile"),
          <Avatar src={avatar} initial={initial} className="w-6 h-6 rounded-full bg-elevated-2 text-[11px] font-semibold overflow-hidden" />,
        )}
      </nav>
    </div>
  );
}
