import { useEffect, useState } from "react";
import { Check, Copy, Loader2, Users } from "lucide-react";
import { Backdrop } from "@/components/Modal";
import Toggle from "@/components/Toggle";
import TrackArt from "@/components/TrackArt";
import { linkFor } from "@/lib/share";
import { peekRoom, type Room, type RoomInvite } from "@/lib/listen";

interface Props {
  room: Room | null;
  /** A room someone was invited to, before they've joined it. */
  invite: string | null;
  onStart: () => Promise<void>;
  /** Resolves with the reason if it couldn't be joined. */
  onJoin: (code: string) => Promise<string | null>;
  onLeave: () => void;
  onSetOpen: (open: boolean) => void;
  onClose: () => void;
}

export default function ListenModal({ room, invite, onStart, onJoin, onLeave, onSetOpen, onClose }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [info, setInfo] = useState<RoomInvite | null>(null);
  const joining = invite && invite !== room?.code ? invite : null;

  useEffect(() => {
    if (!joining) return;
    let gone = false;
    peekRoom(joining).then(
      (i) => !gone && setInfo(i),
      (err) => !gone && setError(err instanceof Error ? err.message : "Couldn't open that listening room."),
    );
    return () => {
      gone = true;
    };
  }, [joining]);

  const run = async (job: () => Promise<string | null | void>) => {
    setBusy(true);
    setError(null);
    try {
      const problem = await job();
      if (problem) setError(problem);
      return !problem;
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Try again.");
      return false;
    } finally {
      setBusy(false);
    }
  };
  const link = room && linkFor({ type: "listen", id: room.code });
  const copy = () =>
    link &&
    navigator.clipboard.writeText(link).then(
      () => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      },
      () => setError("Couldn't copy the link. Select it and copy it yourself."),
    );

  const title = joining ? (info ? `Listen with ${info.host}` : "Listen together") : room?.role === "guest" ? `Listening with ${room.host}` : "Listen together";
  return (
    <Backdrop onClose={onClose} label="Listen together" className="items-center justify-center p-6">
      <div className="w-full max-w-[400px] max-h-full overflow-y-auto rounded-2xl bg-surface p-5 shadow-dialog animate-scale-in">
        <div className="flex items-center gap-3">
          <Users size={20} className="text-accent shrink-0" />
          <h2 className="text-[17px] font-semibold tracking-[-0.02em] truncate">{title}</h2>
        </div>

        {joining ? (
          <>
            {info?.track && (
              <div className="flex items-center gap-3 mt-4 rounded-xl bg-elevated p-2.5">
                {info.track.cover && <img src={info.track.cover} alt="" className="w-11 h-11 rounded-md object-cover shrink-0" />}
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-medium truncate">{info.track.title}</span>
                  <span className="block text-[12px] text-muted truncate">{info.track.artist}</span>
                </span>
              </div>
            )}
            {!error && <p className="text-[13px] text-muted mt-3">You'll hear what they hear, at the same time. You can add songs to their queue.</p>}
          </>
        ) : room ? (
          <>
            {link && (
              <div className="flex items-center gap-2 mt-4 rounded-xl bg-elevated p-1.5 pl-3">
                <input readOnly value={link} aria-label="Invite link" onFocus={(e) => e.currentTarget.select()} className="flex-1 min-w-0 bg-transparent text-[13px] outline-none" />
                <button onClick={copy} className="btn btn-accent shrink-0 inline-flex items-center gap-1.5">
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
            )}
            <div className="text-[12px] text-muted mt-4 mb-1.5">{room.people.length === 1 ? "Just you so far. Send the link to a friend." : `${room.people.length} people here`}</div>
            <ul className="max-h-[200px] overflow-y-auto space-y-1">
              {room.people.map((name, i) => (
                <li key={i} className="flex items-center gap-2.5 text-[13px]">
                  <span aria-hidden="true" className="w-7 h-7 rounded-full bg-elevated-2 grid place-items-center text-[12px] font-semibold shrink-0">{name.slice(0, 1).toUpperCase()}</span>
                  <span className="truncate">{name}</span>
                  {i === 0 && <span className="text-[11px] text-muted">Host</span>}
                </li>
              ))}
            </ul>
            {room.role === "host" ? (
              <div className="flex items-center justify-between gap-3 mt-4 text-[13px]">
                Friends can add songs
                <Toggle checked={room.open} onChange={onSetOpen} label="Friends can add songs" />
              </div>
            ) : (
              <p className="text-[12px] text-muted mt-4">
                {room.open ? "To add a song, open its menu and choose Add to queue." : `${room.host} is picking the songs.`}
              </p>
            )}
            {room.upcoming.length > 0 && (
              <>
                <div className="text-[12px] text-muted mt-4 mb-1.5">Up next</div>
                <ul className="max-h-[184px] overflow-y-auto space-y-1.5">
                  {room.upcoming.map((t) => (
                    <li key={t.id} className="flex items-center gap-2.5">
                      <TrackArt cover={t.cover} className="w-9 h-9 rounded-md shrink-0" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] truncate">{t.title}</span>
                        <span className="block text-[12px] text-muted truncate">{t.artist}{t.addedBy ? ` · added by ${t.addedBy}` : ""}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        ) : (
          <p className="text-[13px] text-muted mt-3">Send friends a link and they'll hear what you're playing, at the same time. They can add songs to your queue. They need a free Vira account, and it works in the browser too.</p>
        )}

        {error && <p role="alert" className="text-[13px] text-danger mt-3">{error}</p>}
        <div className="flex justify-end gap-2 mt-5">
          {room && !joining && (
            <button onClick={() => { onLeave(); onClose(); }} className="btn">
              {room.role === "host" ? "End for everyone" : "Leave"}
            </button>
          )}
          <button onClick={onClose} className="btn">
            {room && !joining ? "Done" : "Not now"}
          </button>
          {(joining ? !!info : !room) && (
            <button
              autoFocus
              disabled={busy}
              onClick={() => void (joining ? run(() => onJoin(joining)).then((ok) => ok && onClose()) : run(onStart))}
              className="btn btn-accent inline-flex items-center gap-1.5"
            >
              {busy && <Loader2 size={14} className="animate-spin" />}
              {joining ? "Join" : "Start"}
            </button>
          )}
        </div>
      </div>
    </Backdrop>
  );
}
