import ArtistLink from "@/components/ArtistLink";
import { useSyncExternalStore } from "react";
import { ListMusic, Pause, Play, SkipForward } from "lucide-react";
import type { Route } from "@/types";
import type { LayoutId as Layout } from "@/types";
import { cn } from "@/lib/utils";
import { useTime } from "@/lib/clock";
import Avatar from "@/components/Avatar";
import TrackArt from "@/components/TrackArt";
import { GearIcon, HomeIcon, LibraryIcon, SearchIcon } from "@/components/Icons";
import PhoneQueue from "@/components/PhoneQueue";
import type PlayerBar from "@/components/PlayerBar";
import { ListenIcon } from "@/components/PlayerBar";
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
  layout: Layout;
  route: Route;
  overlay: Overlay | null;
  initial: string;
  avatar: string | null;
  player: Omit<ComponentProps<typeof PlayerBar>, "variant">;
  onNavigate: (route: Route) => void;
  onOpen: (overlay: Overlay) => void;
  /** Shown just above the mini player, such as "Listening on Desktop app". */
  banner?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * The page, a small player that opens the lyrics, and a tab bar along the bottom, like a phone music app.
 * Each layout from Settings has its own phone look: Classic is flat, Float floats rounded cards over the
 * background, and Studio is edge to edge with accent highlights.
 */
export default function MobileShell({ layout, route, overlay, initial, avatar, player, onNavigate, onOpen, banner, children }: Props) {
  const time = useTime();
  const { track, isPlaying, duration } = player;
  const float = layout === "float";
  const studio = layout === "studio";
  const tab = (label: string, active: boolean, onClick: () => void, icon: React.ReactNode) => (
    <button
      aria-label={label}
      aria-current={active ? "page" : undefined}
      onClick={onClick}
      className={cn(
        "relative flex-1 flex flex-col items-center gap-0.5 pt-2 pb-1 text-[10.5px] font-medium transition-colors",
        active ? (studio ? "text-accent" : "text-primary") : "text-muted",
        float && "rounded-full pb-1.5",
        float && active && "bg-elevated-2",
        studio && "uppercase tracking-[0.08em] text-[9.5px]",
      )}
    >
      {studio && active && <span aria-hidden="true" className="absolute top-0 left-1/2 -translate-x-1/2 w-6 h-[3px] rounded-b-full bg-accent" />}
      <span className="h-6 flex items-center">{icon}</span>
      {label}
    </button>
  );

  return (
    // Added to the home screen, iPhone draws the app under the clock, so the top leaves room for it, and for the Christmas lights.
    <div className="h-full w-full bg-app text-primary flex flex-col overflow-hidden pt-[calc(env(safe-area-inset-top)+var(--lights,0px))]">
      <main className={cn("flex-1 min-h-0 overflow-hidden bg-panel relative", float && "m-2 mb-1 rounded-[22px] shadow-soft")}>{children}</main>

      {banner && <div className="shrink-0 px-2 pt-1.5">{banner}</div>}

      {track && (
        <div className={cn("relative overflow-hidden", float ? "mx-3 mb-2 mt-1 rounded-full bg-elevated shadow-dialog" : studio ? "border-t border-[color:var(--border-subtle)] bg-panel" : "mx-2 mb-1 mt-1 rounded-xl bg-elevated shadow-lg")}>
          <div className={cn("flex items-center gap-3 p-2", float && "pr-3", studio && "px-3")}>
            <button onClick={player.onToggleLyrics} aria-label="Open lyrics" className="flex items-center gap-3 min-w-0 flex-1 text-left">
              <TrackArt cover={track.cover} className={cn("w-10 h-10 shrink-0", float ? "rounded-full" : studio ? "rounded-none" : "rounded-md")} />
              <span className="min-w-0">
                <span className="block text-[13px] font-semibold truncate">{track.title}</span>
                <span className="block text-[12px] text-muted truncate"><ArtistLink photo name={track.artist} /></span>
              </span>
            </button>
            <div className="flex shrink-0">
            <button onClick={player.onListenTogether} aria-label="Listen together" className={cn("icon-btn h-10 min-w-[36px] shrink-0", player.listeners > 0 ? "text-accent" : "text-muted")}>
              <ListenIcon size={19} count={player.listeners} />
            </button>
            <button onClick={player.onToggleQueue} aria-label="Queue, shuffle and loop" className="icon-btn w-9 h-10 shrink-0 text-muted">
              <ListMusic size={20} />
            </button>
            <button onClick={player.onTogglePlay} aria-label={isPlaying ? "Pause" : "Play"} className="icon-btn w-10 h-10 shrink-0">
              {isPlaying ? <Pause size={22} fill="currentColor" /> : <Play size={22} fill="currentColor" />}
            </button>
            <button onClick={player.onNext} aria-label="Next" className="icon-btn w-10 h-10 shrink-0">
              <SkipForward size={20} fill="currentColor" />
            </button>
            </div>
          </div>
          <span
            aria-hidden="true"
            className={cn("absolute bottom-0 rounded-full bg-[color:var(--border-subtle)]", float ? "left-8 right-8 h-[2px]" : studio ? "left-0 right-0 top-0 bottom-auto h-[3px] rounded-none" : "left-2 right-2 h-[2px]")}
          >
            <span className={cn("block h-full rounded-full", studio ? "bg-accent" : "bg-primary")} style={{ width: `${duration > 0 ? Math.min(100, (time / duration) * 100) : 0}%` }} />
          </span>
        </div>
      )}

      <nav
        aria-label="Main"
        className={cn(
          "shrink-0 flex",
          float
            ? "mx-3 mb-[max(8px,env(safe-area-inset-bottom))] p-1 rounded-full bg-elevated shadow-dialog"
            : "border-t border-[color:var(--border-subtle)] pb-[env(safe-area-inset-bottom)]",
          studio && "bg-panel",
        )}
      >
        {tab("Home", !overlay && (route.view === "home" || route.view === "discover"), () => onNavigate({ view: "home" }), <HomeIcon />)}
        {tab("Search", overlay === "search", () => onOpen("search"), <SearchIcon />)}
        {tab("Library", !overlay && route.view !== "home" && route.view !== "discover", () => onNavigate({ view: "library" }), <LibraryIcon />)}
        {tab("Settings", overlay === "settings", () => onOpen("settings"), <GearIcon />)}
        {tab(
          "You",
          overlay === "profile",
          () => onOpen("profile"),
          <Avatar src={avatar} initial={initial} className="w-6 h-6 rounded-full bg-elevated-2 text-[11px] font-semibold overflow-hidden" />,
        )}
      </nav>
      {player.showQueue && <PhoneQueue player={player} />}
    </div>
  );
}
