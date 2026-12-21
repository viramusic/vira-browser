import ArtistLink from "@/components/ArtistLink";
import { useState } from "react";
import { Play, Plus } from "lucide-react";
import Modal from "@/components/Modal";
import { openTrackMenu } from "@/components/TrackMenu";
import TrackArt from "@/components/TrackArt";
import { useActions } from "@/lib/actions";
import type { SharedPlaylist } from "@/lib/share";
import { formatTime } from "@/lib/utils";

interface Props {
  playlist: SharedPlaylist;
  onSave: () => Promise<void>;
  onClose: () => void;
}

export default function SharedPlaylistModal({ playlist, onSave, onClose }: Props) {
  const { playTracks } = useActions();
  const [saving, setSaving] = useState(false);
  const { tracks } = playlist;
  return (
    <Modal open title={playlist.name} onClose={onClose} wide>
      <p className="-mt-3 text-[13px] text-muted">
        Shared by {playlist.owner} · {tracks.length} {tracks.length === 1 ? "song" : "songs"}
      </p>
      <div className="mt-4 flex gap-2">
        <button
          disabled={!tracks.length}
          onClick={() => {
            playTracks(tracks);
            onClose();
          }}
          className="btn btn-accent"
        >
          <Play size={14} fill="currentColor" /> Play all
        </button>
        <button
          disabled={!tracks.length || saving}
          onClick={() => {
            setSaving(true);
            void onSave().finally(() => setSaving(false));
          }}
          className="btn"
        >
          <Plus size={15} /> {saving ? "Saving…" : "Save to my library"}
        </button>
      </div>
      <ul className="mt-4 max-h-[46vh] overflow-y-auto -mx-2">
        {tracks.map((t, i) => (
          <li key={t.rowId ?? i} onContextMenu={(e) => openTrackMenu(e, t)} className="rounded-lg hover:bg-hover flex items-center gap-3 px-2 py-1.5">
            <TrackArt cover={t.cover} className="w-10 h-10 rounded-md shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-medium truncate">{t.title}</div>
              <div className="text-[12px] text-muted truncate"><ArtistLink name={t.artist} /></div>
            </div>
            <span className="text-[12px] text-muted tabular-nums">{formatTime(t.duration)}</span>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
