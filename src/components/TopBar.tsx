import Avatar from "@/components/Avatar";
import { ChevronLeft, ChevronRight, Search, Settings } from "lucide-react";
import type { AppConfig, BuiltInCollection, Route } from "@/types";
import type { PlaylistUi } from "@/lib/usePlaylists";
import WindowControls from "@/components/WindowControls";
import { cn } from "@/lib/utils";

type Overlay = "search" | "settings" | "profile";

interface Props {
  route: Route;
  overlay: Overlay | null;
  config: AppConfig;
  playlists: PlaylistUi[];
  initial: string;
  avatar: string | null;
  canBack: boolean;
  canForward: boolean;
  onBack: () => void;
  onForward: () => void;
  onNavigate: (route: Route) => void;
  onOpen: (overlay: Overlay) => void;
}

/** One row across the top: wordmark, tabs, shelf of playlists, search and account. */
export default function TopBar({ route, overlay, config, playlists, initial, avatar, canBack, canForward, onBack, onForward, onNavigate, onOpen }: Props) {
  const openId = route.view === "collection" ? route.id : null;
  const builtIns: Array<{ id: BuiltInCollection; label: string; show: boolean }> = [
    { id: "liked", label: "Liked", show: true },
    { id: "recent", label: "Recent", show: config.sidebar.showRecent },
    { id: "local", label: "On this device", show: config.sidebar.showLocal },
  ];
  const pinned = new Set(config.pinnedPlaylists);
  const shown = config.sidebar.pinnedOnly
    ? playlists.filter((p) => pinned.has(p.id))
    : [...playlists].sort((a, b) => Number(pinned.has(b.id)) - Number(pinned.has(a.id)));
  const shelf = [...builtIns.filter((b) => b.show).map((b) => ({ id: b.id as string, label: b.label })), ...shown.map((p) => ({ id: p.id, label: p.name }))];

  const tabs: Array<{ label: string; active: boolean; go: () => void }> = [
    { label: "Listen", active: !overlay && route.view === "home", go: () => onNavigate({ view: "home" }) },
    { label: "Discover", active: overlay === "search", go: () => onOpen("search") },
    { label: "Library", active: !overlay && route.view === "library", go: () => onNavigate({ view: "library" }) },
  ];
  const nav = "w-7 h-7 inline-flex items-center justify-center rounded-md text-muted hover:text-primary hover:bg-hover disabled:opacity-30 disabled:hover:bg-transparent transition-colors";

  return (
    <header className="h-14 shrink-0 flex items-center gap-5 pl-5 pr-1 border-b border-subtle">
      <button aria-label="Vira home" onClick={() => onNavigate({ view: "home" })} className="no-drag display italic text-[26px] leading-none text-accent -mt-1">
        vira
      </button>

      <div className="no-drag flex items-center">
        <button aria-label="Back" disabled={!canBack} onClick={onBack} className={nav}>
          <ChevronLeft size={16} />
        </button>
        <button aria-label="Forward" disabled={!canForward} onClick={onForward} className={nav}>
          <ChevronRight size={16} />
        </button>
      </div>

      <nav aria-label="Main" className="no-drag flex items-center gap-5 h-full">
        {tabs.map((t) => (
          <button
            key={t.label}
            onClick={t.go}
            aria-current={t.active ? "page" : undefined}
            className={cn(
              "relative h-full text-[13px] font-medium transition-colors",
              t.active ? "text-primary" : "text-muted hover:text-primary",
            )}
          >
            {t.label}
            {t.active && <span className="absolute left-0 right-0 bottom-0 h-[2px] bg-accent" />}
          </button>
        ))}
      </nav>

      <div data-tauri-drag-region className="drag-region flex-1 min-w-0 h-full flex items-center">
        {shelf.length > 0 && (
          <div
            className="no-drag flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full"
            style={{ maskImage: "linear-gradient(90deg, #000 calc(100% - 32px), transparent)" }}
          >
            {shelf.map((s) => (
              <button
                key={s.id}
                onClick={() => onNavigate({ view: "collection", id: s.id })}
                className={cn(
                  "shrink-0 h-7 px-3 rounded-full text-[12px] border transition-colors max-w-[160px] truncate",
                  openId === s.id ? "border-accent text-accent" : "border-subtle text-muted hover:text-primary hover:border-[color:var(--border-strong)]",
                )}
              >
                {s.label}
              </button>
            ))}
            <span className="w-6 shrink-0" />
          </div>
        )}
      </div>

      <button
        onClick={() => onOpen("search")}
        className="no-drag h-8 w-[200px] px-3 rounded-md bg-surface hover:bg-elevated text-[13px] text-muted flex items-center gap-2 transition-colors"
      >
        <Search size={14} /> Search
      </button>
      <div className="no-drag flex items-center gap-1">
        <button aria-label="Settings" title="Settings" onClick={() => onOpen("settings")} className="icon-btn">
          <Settings size={16} />
        </button>
        <button
          title="Your profile"
          aria-label="Your profile"
          onClick={() => onOpen("profile")}
          className="w-8 h-8 rounded-full bg-elevated-2 hover:brightness-110 text-[13px] font-medium text-primary transition"
        >
          <Avatar src={avatar} initial={initial} className="w-full h-full rounded-[inherit]" />
        </button>
        <span className="w-px h-5 bg-[color:var(--border-subtle)] mx-1" />
        <WindowControls />
      </div>
    </header>
  );
}
