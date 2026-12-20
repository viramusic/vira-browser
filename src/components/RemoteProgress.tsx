import { useEffect, useState } from "react";
import type { RemotePlayback } from "@/lib/devices";
import { cn } from "@/lib/utils";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Where the song on the other device is now: its last report plus the time since, ticking every second. */
export function remoteTime(remote: RemotePlayback) {
  const at = remote.position + Math.max(0, (Date.now() - remote.updatedAt) / 1000);
  const length = remote.track.duration || 0;
  return length > 0 ? Math.min(at, length) : at;
}

export default function RemoteProgress({ remote, dark = false }: { remote: RemotePlayback; dark?: boolean }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => tick((n) => n + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const at = remoteTime(remote);
  const length = remote.track.duration || 0;
  return (
    <span className="flex items-center gap-2 mt-1 text-[11px] tabular-nums">
      <span className={dark ? "text-white/60" : "text-muted"}>{clock(at)}</span>
      <span className={cn("relative h-1 flex-1 min-w-[80px] rounded-full overflow-hidden", dark ? "bg-white/20" : "bg-[color:var(--border-subtle)]")}>
        <span className={cn("absolute inset-y-0 left-0 rounded-full", dark ? "bg-white" : "bg-accent")} style={{ width: `${length > 0 ? (at / length) * 100 : 0}%` }} />
      </span>
      {length > 0 && <span className={dark ? "text-white/60" : "text-muted"}>{clock(length)}</span>}
    </span>
  );
}
