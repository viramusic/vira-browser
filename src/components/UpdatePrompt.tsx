import { useEffect } from "react";
import { Download, X } from "lucide-react";
import { checkForUpdates, hideUpdate, installUpdate, useUpdates } from "@/lib/updates";

const CHECK_EVERY = 2 * 60 * 60 * 1000;

/** Offers a new version when the API has one, then downloads it and restarts into it. */
export default function UpdatePrompt() {
  const { status, update, percent, hidden } = useUpdates();

  useEffect(() => {
    if ((import.meta as any).env?.DEV) return;
    void checkForUpdates(false);
    const id = window.setInterval(() => void checkForUpdates(false), CHECK_EVERY);
    return () => window.clearInterval(id);
  }, []);

  if (!update || hidden) return null;
  const busy = status === "downloading" || status === "restarting";

  return (
    <div role="dialog" aria-labelledby="update-title" className="pop fixed right-4 bottom-[96px] z-[95] w-[320px] p-4 animate-scale-in">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="update-title" className="text-[15px] font-semibold text-primary">New update!</h2>
          <p className="mt-0.5 text-[13px] text-muted">Vira {update.version} is ready.</p>
        </div>
        {!busy && (
          <button onClick={hideUpdate} className="icon-btn -mt-1 -mr-1" aria-label="Not now">
            <X size={16} />
          </button>
        )}
      </div>
      {update.body && <p className="mt-2.5 text-[13px] text-primary whitespace-pre-line max-h-[140px] overflow-y-auto">{update.body}</p>}
      {status === "failed" && (
        <p className="mt-2.5 text-[13px] text-[color:var(--danger)]">The update didn't work. Check your connection and try again.</p>
      )}
      {busy ? (
        <div className="mt-4" role="status">
          <div className="h-1 rounded-full overflow-hidden bg-[color:var(--border-strong)]">
            <div
              className="h-full rounded-full bg-accent-strong transition-[width] duration-200"
              style={{ width: `${status === "downloading" ? (percent ?? 4) : 100}%` }}
            />
          </div>
          <p className="mt-2 text-[12px] text-muted">
            {status === "restarting" ? "Restarting Vira…" : percent === null ? "Downloading…" : `Downloading… ${percent}%`}
          </p>
        </div>
      ) : (
        <button onClick={() => void installUpdate()} className="btn btn-accent w-full mt-4">
          <Download size={15} /> {status === "failed" ? "Try again" : "Update and restart"}
        </button>
      )}
    </div>
  );
}
