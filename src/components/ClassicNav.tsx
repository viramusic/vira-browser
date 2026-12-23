import { ChevronLeft, ChevronRight, Search, Settings } from "lucide-react";
import Avatar from "@/components/Avatar";
import CollectionArt, { PlaylistArt } from "@/components/CollectionArt";
import { ViraMark } from "@/components/Icons";
import { cn } from "@/lib/utils";
import type { PlaylistUi } from "@/lib/usePlaylists";
import type { AppConfig, BuiltInCollection, Route } from "@/types";

type Overlay = "search" | "settings" | "profile";

interface NavProps {
  route: Route;
  overlay: Overlay | null;
  initial: string;
  avatar: string | null;
  canBack: boolean;
  canForward: boolean;
  onBack: () => void;
  onForward: () => void;
  onNavigate: (route: Route) => void;
  onOpen: (overlay: Overlay) => void;
}

/** Classic layout: one row above the page with the pages, search and your account. */
export default function ClassicNav({ route, overlay, initial, avatar, canBack, canForward, onBack, onForward, onNavigate, onOpen }: NavProps) {
  const tab = (label: string, view: "home" | "library") => {
    const active = !overlay && route.view === view;
    return (
      <button
        aria-current={active ? "page" : undefined}
        onClick={() => onNavigate({ view })}
        className={cn("vira-link no-drag relative h-9 px-2.5 text-[14px] font-semibold transition-colors", active ? "text-primary" : "text-muted hover:text-primary")}
      >
        {label}
        {active && <span aria-hidden="true" className="absolute left-2.5 right-2.5 bottom-0.5 h-[3px] rounded-full bg-[color:var(--accent-strong)]" />}
      </button>
    );
  };
  const step = "icon-btn no-drag w-7 disabled:opacity-30 disabled:pointer-events-none";
  return (
    <header data-tauri-drag-region className="vira-topbar drag-region relative z-10 h-[60px] shrink-0 flex items-center gap-1 pl-6 pr-4">
      <button aria-label="Vira home" onClick={() => onNavigate({ view: "home" })} className="vira-logo no-drag text-accent rounded-lg mr-3">
        <ViraMark size={30} />
      </button>
      {tab("Home", "home")}
      {tab("Library", "library")}
      <button aria-label="Back" disabled={!canBack} onClick={onBack} className={cn("vira-back ml-2", step)}>
        <ChevronLeft size={18} />
      </button>
      <button aria-label="Forward" disabled={!canForward} onClick={onForward} className={cn("vira-forward", step)}>
        <ChevronRight size={18} />
      </button>
      <button
        onClick={() => onOpen("search")}
        className="vira-search-button no-drag ml-auto h-9 w-[min(300px,34%)] flex items-center gap-2.5 px-3 rounded-lg bg-surface text-[13px] text-muted hover:text-primary transition-colors"
      >
        <Search size={15} className="shrink-0" /> <span className="truncate">Search for music</span>
      </button>
      <button aria-label="Settings" title="Settings" onClick={() => onOpen("settings")} className="vira-settings-button icon-btn no-drag w-9 h-9 ml-1.5">
        <Settings size={18} />
      </button>
      <button aria-label="Your profile" title="Your profile" onClick={() => onOpen("profile")} className="vira-profile-button no-drag w-9 h-9 shrink-0 rounded-full overflow-hidden bg-elevated text-[13px] font-semibold">
        <Avatar src={avatar} initial={initial} className="w-full h-full" />
      </button>
    </header>
  );
}

interface ShelfProps {
  route: Route;
  config: AppConfig;
  playlists: PlaylistUi[];
  onNavigate: (route: Route) => void;
}

/** Classic layout: your playlists in a row along the bottom. */
export function Shelf({ route, config, playlists, onNavigate }: ShelfProps) {
  const openId = route.view === "collection" ? route.id : null;
  const builtIns: Array<{ id: BuiltInCollection; label: string; show: boolean }> = [
    { id: "liked", label: "Liked songs", show: true },
    { id: "recent", label: "Recently played", show: config.sidebar.showRecent },
    { id: "local", label: "On this device", show: config.sidebar.showLocal },
  ];
  const pinned = new Set(config.pinnedPlaylists);
  const shown = config.sidebar.pinnedOnly
    ? playlists.filter((p) => pinned.has(p.id))
    : [...playlists].sort((a, b) => Number(pinned.has(b.id)) - Number(pinned.has(a.id)));
  const item = (id: string, label: string, art: React.ReactNode) => (
    <button
      key={id}
      title={label}
      aria-current={openId === id ? "page" : undefined}
      onClick={() => onNavigate({ view: "collection", id })}
      className={cn("vira-playlist h-11 max-w-[190px] shrink-0 flex items-center gap-2.5 pl-1.5 pr-3.5 rounded-xl transition-colors", openId === id ? "bg-elevated" : "hover:bg-hover")}
    >
      <span className="w-8 h-8 shrink-0 rounded-md overflow-hidden">{art}</span>
      <span className="text-[13px] font-medium truncate">{label}</span>
    </button>
  );
  return (
    <nav
      aria-label="Playlists"
      // A mouse wheel only goes up and down, so turn that into sideways.
      onWheel={(e) => {
        if (!e.deltaX) e.currentTarget.scrollLeft += e.deltaY;
      }}
      className="vira-playlists h-[60px] shrink-0 flex items-center gap-1 px-4 overflow-x-auto no-scrollbar border-t border-subtle"
    >
      {builtIns.filter((b) => b.show).map((b) => item(b.id, b.label, <CollectionArt kind={b.id} />))}
      {shown.map((p) => item(p.id, p.name, <PlaylistArt cover={p.cover} />))}
    </nav>
  );
}
