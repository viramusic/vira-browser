import { useState } from "react";
import { cn, mediaUrl } from "@/lib/utils";

/** The person's profile picture, or the first letter of their name when they have none or it doesn't load. */
export default function Avatar({ src, initial, className }: { src: string | null; initial: string; className?: string }) {
  const [broken, setBroken] = useState<string | null>(null);
  if (src && broken !== src) {
    return <img src={mediaUrl(src)} alt="" referrerPolicy="no-referrer" draggable={false} onError={() => setBroken(src)} className={cn("object-cover", className)} />;
  }
  return <span className={cn("flex items-center justify-center", className)}>{initial}</span>;
}
