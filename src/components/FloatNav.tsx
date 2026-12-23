import Avatar from "@/components/Avatar";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Settings } from "lucide-react";
import type { AppConfig, BuiltInCollection, Route } from "@/types";
import type { PlaylistUi } from "@/lib/usePlaylists";
import CollectionArt, { PlaylistArt } from "@/components/CollectionArt";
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

/** Float layout: the wordmark, a pill of tabs in the middle, and the account on the right. */
export default function FloatNav({ route, overlay, config, playlists, initial, avatar, canBack, canForward, onBack, onForward, onNavigate, onOpen }: Props) {
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(false);
    };
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [menu]);

  const builtIns: Array<{ id: BuiltInCollection; label: string; show: boolean }> = [
    { id: "liked", label: "Liked songs", show: true },
    { id: "recent", label: "Recently played", show: config.sidebar.showRecent },
    { id: "local", label: "On this device", show: config.sidebar.showLocal },
  ];
  const pinned = new Set(config.pinnedPlaylists);
  const shown = config.sidebar.pinnedOnly
    ? playlists.filter((p) => pinned.has(p.id))
    : [...playlists].sort((a, b) => Number(pinned.has(b.id)) - Number(pinned.has(a.id)));

  const inCollection = !overlay && route.view === "collection";
  const tabs = [
    { label: "Home", active: !overlay && route.view === "home", go: () => onNavigate({ view: "home" }) },
    { label: "Search", active: overlay === "search", go: () => onOpen("search") },
    { label: "Library", active: !overlay && route.view === "library", go: () => onNavigate({ view: "library" }) },
  ];
  const pill = (active: boolean) =>
    cn(
      "h-8 px-4 rounded-full text-[13px] font-medium transition-colors inline-flex items-center gap-1.5",
      active ? "btn-accent" : "text-muted hover:text-primary",
    );
  const nav = "w-7 h-7 inline-flex items-center justify-center rounded-full text-muted hover:text-primary hover:bg-hover disabled:opacity-30 disabled:hover:bg-transparent transition-colors";
  const go = (id: string) => {
    setMenu(false);
    onNavigate({ view: "collection", id });
  };

  return (
    <header className="vira-topbar relative z-40 h-14 shrink-0 flex items-center pl-5 pr-1">
      <div data-tauri-drag-region className="drag-region absolute inset-0" />
      <button aria-label="Vira home" onClick={() => onNavigate({ view: "home" })} className="vira-logo no-drag relative wide font-bold text-[19px] tracking-[-0.04em] text-accent">
        vira
      </button>
      <div className="no-drag relative flex items-center ml-4">
        <button aria-label="Back" disabled={!canBack} onClick={onBack} className={"vira-back " + (nav)}>
          <ChevronLeft size={16} />
        </button>
        <button aria-label="Forward" disabled={!canForward} onClick={onForward} className={"vira-forward " + (nav)}>
          <ChevronRight size={16} />
        </button>
      </div>

      <nav
        aria-label="Main"
        className="vira-tabs no-drag absolute left-1/2 -translate-x-1/2 flex items-center gap-0.5 p-1 rounded-full border border-subtle bg-[color-mix(in_srgb,var(--bg-elevated)_70%,transparent)]"
      >
        {tabs.map((t) => (
          <button key={t.label} onClick={t.go} aria-current={t.active ? "page" : undefined} className={"vira-link " + (pill(t.active))}>
            {t.label}
          </button>
        ))}
        <div ref={menuRef} className="relative">
          <button onClick={() => setMenu((m) => !m)} aria-expanded={menu} className={pill(inCollection)}>
            Playlists <ChevronDown size={13} className={cn("transition-transform", menu && "rotate-180")} />
          </button>
          {menu && (
            <div className="vira-playlists pop absolute left-1/2 -translate-x-1/2 top-11 w-[260px] max-h-[420px] overflow-y-auto p-1.5 animate-scale-in">
              {builtIns.filter((b) => b.show).map((b) => (
                <button key={b.id} onClick={() => go(b.id)} className="vira-playlist w-full flex items-center gap-3 p-1.5 rounded-lg hover:bg-hover text-left">
                  <CollectionArt kind={b.id} className="w-9 h-9 rounded-md overflow-hidden shrink-0" />
                  <span className="text-[13px] text-primary truncate">{b.label}</span>
                </button>
              ))}
              {shown.length > 0 && <div className="h-px bg-[color:var(--border-subtle)] my-1.5 mx-1.5" />}
              {shown.map((p) => (
                <button key={p.id} onClick={() => go(p.id)} className="vira-playlist w-full flex items-center gap-3 p-1.5 rounded-lg hover:bg-hover text-left">
                  <PlaylistArt cover={p.cover} className="w-9 h-9 rounded-md shrink-0" />
                  <span className="text-[13px] text-primary truncate">{p.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </nav>

      <div className="no-drag relative ml-auto flex items-center gap-1">
        <button aria-label="Settings" title="Settings" onClick={() => onOpen("settings")} className="vira-settings-button icon-btn rounded-full">
          <Settings size={16} />
        </button>
        <button
          title="Your profile"
          aria-label="Your profile"
          onClick={() => onOpen("profile")}
          className="vira-profile-button w-8 h-8 rounded-full bg-elevated-2 hover:brightness-110 text-[13px] font-medium text-primary transition"
        >
          <Avatar src={avatar} initial={initial} className="w-full h-full rounded-[inherit]" />
        </button>
        <span className="w-px h-5 bg-[color:var(--border-subtle)] mx-1" />
        <WindowControls />
      </div>
    </header>
  );
}
