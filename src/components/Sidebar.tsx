import Avatar from "@/components/Avatar";
import type { AppConfig, BuiltInCollection, Route } from "@/types";
import { cn } from "@/lib/utils";
import type { PlaylistUi } from "@/lib/usePlaylists";
import CollectionArt, { PlaylistArt } from "@/components/CollectionArt";
import { GearIcon, HomeIcon, LibraryIcon, SearchIcon, ViraMark } from "@/components/Icons";

interface Props {
  route: Route;
  overlay: "search" | "settings" | "profile" | null;
  config: AppConfig;
  playlists: PlaylistUi[];
  initial: string;
  avatar: string | null;
  onNavigate: (route: Route) => void;
  onOpen: (overlay: "search" | "settings" | "profile") => void;
}

function NavButton({ label, active, onClick, children }: { label: string; active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      title={label}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      onClick={onClick}
      className={cn(
        "w-11 h-9 rounded-xl flex items-center justify-center transition-colors",
        active ? "bg-hover text-primary" : "text-primary/70 hover:text-primary hover:bg-hover",
      )}
    >
      {children}
    </button>
  );
}

export default function Sidebar({ route, overlay, config, playlists, initial, avatar, onNavigate, onOpen }: Props) {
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
  const tile = (id: string) =>
    cn(
      "block w-10 h-10 shrink-0 rounded-lg overflow-hidden transition-transform hover:scale-105",
      openId === id && "ring-2 ring-[color:var(--accent-strong)] ring-offset-2 ring-offset-[color:var(--bg-app)]",
    );

  return (
    <aside className="vira-sidebar w-16 shrink-0 flex flex-col items-center pt-2 pb-3">
      <button aria-label="Vira home" onClick={() => onNavigate({ view: "home" })} className="text-accent mb-3 rounded-lg">
        <ViraMark size={32} />
      </button>
      <nav className="flex flex-col items-center gap-2" aria-label="Main">
        <NavButton label="Home" active={!overlay && route.view === "home"} onClick={() => onNavigate({ view: "home" })}>
          <HomeIcon />
        </NavButton>
        <NavButton label="Search" active={overlay === "search"} onClick={() => onOpen("search")}>
          <SearchIcon />
        </NavButton>
        <NavButton label="Library" active={!overlay && route.view !== "home"} onClick={() => onNavigate({ view: "library" })}>
          <LibraryIcon />
        </NavButton>
        <NavButton label="Settings" active={overlay === "settings"} onClick={() => onOpen("settings")}>
          <GearIcon />
        </NavButton>
      </nav>

      <div className="w-7 h-px bg-[color:var(--border-subtle)] mt-3 shrink-0" />

      <div className="flex-1 min-h-0 w-full overflow-y-auto no-scrollbar flex flex-col items-center gap-1.5 py-3">
        {builtIns.filter((b) => b.show).map((b) => (
          <button key={b.id} title={b.label} aria-label={b.label} className={tile(b.id)} onClick={() => onNavigate({ view: "collection", id: b.id })}>
            <CollectionArt kind={b.id} />
          </button>
        ))}
        {shown.map((p) => (
          <button key={p.id} title={p.name} aria-label={p.name} className={tile(p.id)} onClick={() => onNavigate({ view: "collection", id: p.id })}>
            <PlaylistArt cover={p.cover} />
          </button>
        ))}
      </div>

      <button
        title="Your profile"
        aria-label="Your profile"
        onClick={() => onOpen("profile")}
        className="w-10 h-10 shrink-0 rounded-lg bg-elevated-2 hover:brightness-95 text-[14px] font-medium text-primary transition"
      >
        <Avatar src={avatar} initial={initial} className="w-full h-full rounded-[inherit]" />
      </button>
    </aside>
  );
}
