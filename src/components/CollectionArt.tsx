import { Clock, HardDrive, Heart, ListMusic } from "lucide-react";
import type { BuiltInCollection } from "@/types";
import { cn } from "@/lib/utils";
import { useLayout } from "@/lib/layout";

/** Soft mesh gradients: a base colour with blurred blobs on top. */
const ART: Record<BuiltInCollection, { base: string; blobs: string[]; tint: string }> = {
  liked: { base: "#b3a4ee", blobs: ["#cf9bf0 72% 8%", "#a09cf5 22% 52%", "#cdcaf2 85% 45%", "#c9c6f1 18% 96%", "#a58cf0 90% 100%"], tint: "#c3bcec" },
  recent: { base: "#ffc7a3", blobs: ["#ffd09a 70% 6%", "#ffb99c 20% 52%", "#ffe7d5 85% 42%", "#ffe5d4 18% 98%", "#ffb287 92% 100%"], tint: "#ffd5bb" },
  local: { base: "#b4e9df", blobs: ["#9cecc9 70% 6%", "#a9dbee 22% 50%", "#dcf6f0 86% 42%", "#dbf6ef 16% 98%", "#86ded4 92% 100%"], tint: "#bfe9e4" },
};

/** Studio layout: flat, warm blocks of colour with a cream mark, like record sleeves. */
const SLEEVE: Record<BuiltInCollection, { base: string; ink: string }> = {
  liked: { base: "#8a3b24", ink: "#f6dcc4" },
  recent: { base: "#2f4a46", ink: "#d7e8de" },
  local: { base: "#7a6224", ink: "#f4e6bf" },
};

export const collectionTint = (kind: BuiltInCollection) =>
  document.documentElement.dataset.layout === "studio" ? SLEEVE[kind].base : ART[kind].tint;

export default function CollectionArt({ kind, className }: { kind: BuiltInCollection; className?: string }) {
  const layout = useLayout();
  if (layout === "studio") {
    const { base, ink } = SLEEVE[kind];
    return (
      <div className={cn("relative flex items-center justify-center aspect-square", className)} style={{ backgroundColor: base, color: ink }}>
        <span className="absolute inset-[14%] rounded-full border" style={{ borderColor: `${ink}33` }} aria-hidden="true" />
        {kind === "liked" && <Heart className="w-[34%] h-[34%]" strokeWidth={1.4} />}
        {kind === "recent" && <Clock className="w-[34%] h-[34%]" strokeWidth={1.4} />}
        {kind === "local" && <HardDrive className="w-[34%] h-[34%]" strokeWidth={1.4} />}
      </div>
    );
  }
  if (layout === "classic") {
    const Icon = { liked: Heart, recent: Clock, local: HardDrive }[kind];
    return (
      <div className={cn("flex items-center justify-center aspect-square", kind === "liked" ? "bg-accent text-accent-ink" : "bg-elevated-2 text-primary", className)}>
        <Icon className="w-[42%] h-[42%]" strokeWidth={2.2} fill={kind === "liked" ? "currentColor" : "none"} />
      </div>
    );
  }
  const { base, blobs } = ART[kind];
  return (
    <div
      className={cn("relative flex items-center justify-center text-white aspect-square", className)}
      style={{
        backgroundColor: base,
        backgroundImage: blobs
          .map((b) => {
            const [color, x, y] = b.split(" ");
            return `radial-gradient(circle at ${x} ${y}, ${color} 0%, ${color}00 48%)`;
          })
          .join(","),
      }}
    >
      {kind === "liked" && <Heart className="w-1/2 h-1/2" fill="currentColor" strokeWidth={0} />}
      {kind === "recent" && <Clock className="w-[46%] h-[46%]" strokeWidth={2.2} />}
      {kind === "local" && (
        <svg viewBox="0 0 24 24" className="w-1/2 h-1/2" aria-hidden="true">
          <path fill="currentColor" d="M2 5.500A2 2 0 0 1 4 3.500h4.600a2 2 0 0 1 1.500.7l1.100 1.300H20a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-13Z" />
          <path fill="none" stroke="#79cfd3" strokeWidth="1.700" strokeLinecap="round" strokeLinejoin="round" d="M12.700 15.500V9.700l2.400-.6" />
          <circle cx="11" cy="15.500" r="1.800" fill="#79cfd3" />
        </svg>
      )}
    </div>
  );
}

export function PlaylistArt({ cover, className }: { cover?: string; className?: string }) {
  return (
    <div className={cn("aspect-square bg-elevated flex items-center justify-center text-muted overflow-hidden", className)}>
      {cover ? <img src={cover} alt="" className="w-full h-full object-cover" loading="lazy" /> : <ListMusic className="w-1/3 h-1/3" />}
    </div>
  );
}
