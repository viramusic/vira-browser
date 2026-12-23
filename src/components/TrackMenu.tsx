import { Heart, Link2, ListEnd, ListPlus, ListStart, MoreVertical, Trash2 } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Track } from "@/types";
import { cn } from "@/lib/utils";
import { useActions } from "@/lib/actions";
import { shareId } from "@/lib/share";

const WIDTH = 220;
const EDGE = 8;
const item =
  "w-full flex items-center gap-2.5 h-8 px-2.5 rounded-lg text-[13px] text-primary hover:bg-hover focus:bg-hover outline-none text-left";

type Remove = { label: string; run: () => void } | null | undefined;
/** `above` is where the menu's bottom goes if it doesn't fit below `top`. */
type Menu = { track: Track; remove: Remove; left: number; top: number; above: number; opener: HTMLElement | null };

let show: (menu: Menu) => void = () => {};

/** Opens the song menu at the pointer. Use as a row's onContextMenu. */
export function openTrackMenu(e: React.MouseEvent, track: Track, remove?: Remove) {
  e.preventDefault();
  e.stopPropagation();
  show({ track, remove, left: e.clientX, top: e.clientY, above: e.clientY, opener: document.activeElement as HTMLElement | null });
}

/** The ⋮ button that opens the same menu. */
export default function TrackMenu({ track, remove, className }: { track: Track; remove?: Remove; className?: string }) {
  return (
    <button
      type="button"
      aria-label={`More actions for ${track.title}`}
      aria-haspopup="menu"
      onClick={(e) => {
        e.stopPropagation();
        const r = e.currentTarget.getBoundingClientRect();
        show({ track, remove, left: r.right - WIDTH, top: r.bottom + 4, above: r.top - 4, opener: e.currentTarget });
      }}
      onDoubleClick={(e) => e.stopPropagation()}
      className={cn("vira-song-menu", "icon-btn w-7 shrink-0", className)}
    >
      <MoreVertical size={16} />
    </button>
  );
}

/** The one menu every song list shares. Rendered once, in App. */
export function TrackMenuHost() {
  const { play, isLiked, toggleLike, playlists, addToPlaylist, copyLink } = useActions();
  const [menu, setMenu] = useState<Menu | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    show = setMenu;
    return () => {
      show = () => {};
    };
  }, []);

  // Keep the whole menu on screen, above the pointer if there's no room below.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!menu || !el) return;
    const height = el.offsetHeight;
    const top = menu.top + height <= window.innerHeight - EDGE ? menu.top : menu.above - height;
    el.style.left = `${Math.min(Math.max(EDGE, menu.left), window.innerWidth - WIDTH - EDGE)}px`;
    el.style.top = `${Math.min(Math.max(EDGE, top), window.innerHeight - height - EDGE)}px`;
    el.focus({ preventScroll: true });
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const outside = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      const items = [...(ref.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
      const at = items.indexOf(document.activeElement as HTMLElement);
      if (e.key === "ArrowDown") items[(at + 1) % items.length]?.focus();
      else if (e.key === "ArrowUp") items[at <= 0 ? items.length - 1 : at - 1]?.focus();
      else if (e.key === "Escape") {
        close();
        menu.opener?.focus({ preventScroll: true });
      } else if (e.key === "Tab") close();
      else {
        e.stopPropagation(); // player shortcuts wait while the menu is open
        return;
      }
      e.preventDefault(); // and the dialog underneath stays open
      e.stopPropagation();
    };
    document.addEventListener("mousedown", outside);
    document.addEventListener("scroll", outside, true);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", close);
    window.addEventListener("blur", close);
    return () => {
      document.removeEventListener("mousedown", outside);
      document.removeEventListener("scroll", outside, true);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", close);
      window.removeEventListener("blur", close);
    };
  }, [menu]);

  if (!menu) return null;
  const { track, remove } = menu;
  const liked = isLiked(track);
  const option = (key: string, icon: React.ReactNode, label: string, run: () => void, danger = false) => (
    <button
      key={key}
      role="menuitem"
      className={cn("vira-menu-item", item, danger && "text-[color:var(--danger)]")}
      onClick={() => {
        run();
        setMenu(null);
      }}
    >
      <span className="shrink-0">{icon}</span> <span className="truncate">{label}</span>
    </button>
  );

  return createPortal(
    <div
      ref={ref}
      role="menu"
      aria-label={`Actions for ${track.title}`}
      tabIndex={-1}
      className="vira-menu pop fixed z-[90] p-1.5 max-h-[60vh] overflow-y-auto outline-none animate-fade-in"
      style={{ width: WIDTH }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {option("next", <ListStart size={15} />, "Play next", () => play(track, "next"))}
      {option("queue", <ListEnd size={15} />, "Add to queue", () => play(track, "queue"))}
      {option("like", <Heart size={15} fill={liked ? "currentColor" : "none"} />, liked ? "Remove from liked" : "Like", () => toggleLike(track))}
      {shareId(track) && option("link", <Link2 size={15} />, "Copy link", () => copyLink(track))}
      {remove && option("remove", <Trash2 size={15} />, remove.label, remove.run, true)}
      {playlists.length > 0 && <div className="px-2.5 pt-2.5 pb-1 text-[12px] text-muted">Add to playlist</div>}
      {playlists.map((p) => option(p.id, <ListPlus size={15} />, p.name, () => addToPlaylist(p.id, track)))}
    </div>,
    document.body,
  );
}
