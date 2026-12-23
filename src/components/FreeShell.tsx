import { ChevronLeft, ChevronRight } from "lucide-react";
import Avatar from "@/components/Avatar";
import CollectionArt, { PlaylistArt } from "@/components/CollectionArt";
import { GearIcon, HomeIcon, LibraryIcon, SearchIcon, ViraMark } from "@/components/Icons";
import WindowControls from "@/components/WindowControls";
import type { PlaylistUi } from "@/lib/usePlaylists";
import type { AppConfig, BuiltInCollection, Route } from "@/types";

type Overlay = "search" | "settings" | "profile";

interface Props {
  route: Route;
  overlay: Overlay | null;
  config: AppConfig;
  playlists: PlaylistUi[];
  initial: string;
  avatar: string | null;
  name: string;
  canBack: boolean;
  canForward: boolean;
  onBack: () => void;
  onForward: () => void;
  onNavigate: (route: Route) => void;
  onOpen: (overlay: Overlay) => void;
  /** The page. */
  children: React.ReactNode;
  /** The player, as separate pieces. */
  player: React.ReactNode;
}

/**
 * The From scratch layout. Every button and piece of the player sits directly in `.vira-app`, a grid,
 * so a custom layout can put each one anywhere. The starting arrangement is in index.css.
 */
export default function FreeShell({ route, overlay, config, playlists, initial, avatar, name, canBack, canForward, onBack, onForward, onNavigate, onOpen, children, player }: Props) {
  const openId = !overlay && route.view === "collection" ? route.id : null;
  const builtIns: Array<{ id: BuiltInCollection; label: string; show: boolean }> = [
    { id: "liked", label: "Liked songs", show: true },
    { id: "recent", label: "Recently played", show: config.sidebar.showRecent },
    { id: "local", label: "On this device", show: config.sidebar.showLocal },
  ];
  const pinned = new Set(config.pinnedPlaylists);
  const shown = config.sidebar.pinnedOnly
    ? playlists.filter((p) => pinned.has(p.id))
    : [...playlists].sort((a, b) => Number(pinned.has(b.id)) - Number(pinned.has(a.id)));

  const link = (part: string, label: string, icon: React.ReactNode, active: boolean, go: () => void) => (
    <button className={`vira-${part}-button vira-link`} aria-label={label} title={label} aria-current={active ? "page" : undefined} onClick={go}>
      {icon}
      <span className="vira-label">{label}</span>
    </button>
  );
  const item = (id: string, label: string, art: React.ReactNode) => (
    <button key={id} className="vira-playlist" title={label} aria-label={label} aria-current={openId === id ? "page" : undefined} onClick={() => onNavigate({ view: "collection", id })}>
      <span className="vira-playlist-cover">{art}</span>
      <span className="vira-playlist-name">{label}</span>
    </button>
  );

  return (
    <div className="vira-app">
      <div data-tauri-drag-region className="vira-drag drag-region" />
      <button className="vira-logo" aria-label="Vira home" onClick={() => onNavigate({ view: "home" })}>
        <ViraMark size={28} />
      </button>
      <button className="vira-back" aria-label="Back" disabled={!canBack} onClick={onBack}>
        <ChevronLeft size={18} />
      </button>
      <button className="vira-forward" aria-label="Forward" disabled={!canForward} onClick={onForward}>
        <ChevronRight size={18} />
      </button>
      {link("home", "Home", <HomeIcon />, !overlay && route.view === "home", () => onNavigate({ view: "home" }))}
      {link("search", "Search", <SearchIcon />, overlay === "search", () => onOpen("search"))}
      {link("library", "Library", <LibraryIcon />, !overlay && route.view === "library", () => onNavigate({ view: "library" }))}
      <nav className="vira-playlists" aria-label="Playlists">
        {builtIns.filter((b) => b.show).map((b) => item(b.id, b.label, <CollectionArt kind={b.id} />))}
        {shown.map((p) => item(p.id, p.name, <PlaylistArt cover={p.cover} />))}
      </nav>
      {link("settings", "Settings", <GearIcon />, overlay === "settings", () => onOpen("settings"))}
      <button className="vira-profile-button" aria-label="Your profile" title="Your profile" onClick={() => onOpen("profile")}>
        <Avatar src={avatar} initial={initial} className="vira-profile-picture" />
        <span className="vira-profile-name">{name || "Your profile"}</span>
      </button>
      <div className="vira-window-buttons">
        <WindowControls />
      </div>
      <main className="vira-page">{children}</main>
      {player}
    </div>
  );
}
