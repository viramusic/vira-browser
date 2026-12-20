import { Music } from "lucide-react";
import { cn, smallCover } from "@/lib/utils";

/** A song's cover, or a plain music note when it has none. */
export default function TrackArt({ cover, className }: { cover?: string; className?: string }) {
  if (cover) return <img src={smallCover(cover)} alt="" loading="lazy" decoding="async" className={cn("object-cover bg-elevated", className)} />;
  return (
    <span aria-hidden="true" className={cn("flex items-center justify-center bg-elevated text-muted", className)}>
      <Music className="w-2/5 h-2/5" />
    </span>
  );
}
