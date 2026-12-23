import Avatar from "@/components/Avatar";
import type { AppConfig, BuiltInCollection, Route } from "@/types";
import { cn } from "@/lib/utils";
import type { PlaylistUi } from "@/lib/usePlaylists";
import { PlaylistArt } from "@/components/CollectionArt";
import { ViraMark } from "@/components/Icons";
import { ChevronLeft, ChevronRight, Clock, HardDrive, Heart, House, LibraryBig, Search, Settings } from "lucide-react";

interface Props {
  route: Route;
  overlay: "search" | "settings" | "profile" | null;
  config: AppConfig;
  playlists: PlaylistUi[];
  initial: string;
  name?: string;
  avatar: string | null;
  canBack: boolean;
  canForward: boolean;
  onBack: () => void;
  onForward: () => void;
  onNavigate: (route: Route) => void;
  onOpen: (overlay: "search" | "settings" | "profile") => void;
}

/** Studio layout sidebar: a labeled source list, in the style of a desktop music app. */
export default function StudioSidebar(p: Props) {
  const { route, overlay, config, playlists, onNavigate, onOpen } = p;
  const openId = route.view === "collection" ? route.id : null;
  const builtIns: Array<{ id: BuiltInCollection; label: string; icon: typeof Heart; show: boolean }> = [
    { id: "liked", label: "Liked Songs", icon: Heart, show: true },
    { id: "recent", label: "Recently Played", icon: Clock, show: config.sidebar.showRecent },
    { id: "local", label: "On This Device", icon: HardDrive, show: config.sidebar.showLocal },
  ];
  const pinned = new Set(config.pinnedPlaylists);
  const shown = config.sidebar.pinnedOnly
    ? playlists.filter((pl) => pinned.has(pl.id))
    : [...playlists].sort((a, b) => Number(pinned.has(b.id)) - Number(pinned.has(a.id)));

  const row = (active: boolean) =>
    cn(
      "w-full h-8 px-2 rounded-md flex items-center gap-2.5 text-[13px] text-left transition-colors",
      active ? "bg-[color:var(--sidebar-active)] text-primary font-medium" : "text-primary/85 hover:bg-hover",
    );
  const heading = "px-2 pt-4 pb-1 text-[11px] font-semibold text-muted";

  return (
    <aside className="vira-sidebar studio-sidebar w-[232px] shrink-0 flex flex-col border-r border-subtle">
      <div data-tauri-drag-region className="h-[62px] shrink-0 flex items-center gap-1 px-3">
        <button aria-label="Vira home" onClick={() => onNavigate({ view: "home" })} className="vira-logo text-accent mr-auto ml-1">
          <ViraMark size={26} />
        </button>
        <button aria-label="Back" disabled={!p.canBack} onClick={p.onBack} className="vira-back p-1 rounded-md text-muted hover:text-primary disabled:opacity-35">
          <ChevronLeft size={18} />
        </button>
        <button aria-label="Forward" disabled={!p.canForward} onClick={p.onForward} className="vira-forward p-1 rounded-md text-muted hover:text-primary disabled:opacity-35">
          <ChevronRight size={18} />
        </button>
      </div>

      <div className="px-3">
        <button
          onClick={() => onOpen("search")}
          className={cn("vira-search-button", 
            "w-full h-8 px-2.5 rounded-lg flex items-center gap-2 text-[13px] text-muted bg-[color:var(--sidebar-field)] border border-subtle hover:text-primary transition-colors",
            overlay === "search" && "ring-2 ring-[color:var(--accent)]",
          )}
        >
          <Search size={14} /> Search
        </button>
      </div>

      <nav className="vira-playlists flex-1 min-h-0 overflow-y-auto no-scrollbar px-3 pb-3" aria-label="Main">
        <div className="pt-3 space-y-0.5">
          <button className={"vira-link " + row(!overlay && route.view === "home")} onClick={() => onNavigate({ view: "home" })}>
            <House size={16} className="text-accent shrink-0" /> Home
          </button>
          <button className={"vira-link " + row(!overlay && route.view === "library")} onClick={() => onNavigate({ view: "library" })}>
            <LibraryBig size={16} className="text-accent shrink-0" /> Library
          </button>
        </div>

        <div className={heading}>Library</div>
        <div className="space-y-0.5">
          {builtIns.filter((b) => b.show).map((b) => (
            <button key={b.id} className={"vira-playlist " + row(!overlay && openId === b.id)} onClick={() => onNavigate({ view: "collection", id: b.id })}>
              <b.icon size={16} className="text-accent shrink-0" /> {b.label}
            </button>
          ))}
        </div>

        {shown.length > 0 && (
          <>
            <div className={heading}>Playlists</div>
            <div className="space-y-0.5">
              {shown.map((pl) => (
                <button key={pl.id} className={"vira-playlist " + row(!overlay && openId === pl.id)} onClick={() => onNavigate({ view: "collection", id: pl.id })}>
                  <span className="w-5 h-5 rounded-[4px] overflow-hidden shrink-0">
                    <PlaylistArt cover={pl.cover} />
                  </span>
                  <span className="truncate">{pl.name}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </nav>

      <div className="shrink-0 border-t border-subtle px-3 py-2.5 flex items-center gap-2">
        <button onClick={() => onOpen("profile")} className="vira-profile-button flex-1 min-w-0 flex items-center gap-2 rounded-md p-1 hover:bg-hover">
          <Avatar src={p.avatar} initial={p.initial} className="w-7 h-7 rounded-full shrink-0" />
          <span className="text-[13px] text-primary truncate">{p.name || "Your profile"}</span>
        </button>
        <button aria-label="Settings" onClick={() => onOpen("settings")} className={cn("vira-settings-button", "p-1.5 rounded-md hover:bg-hover", overlay === "settings" ? "text-accent" : "text-muted hover:text-primary")}>
          <Settings size={16} />
        </button>
      </div>
    </aside>
  );
}
