import ArtistAvatar from "@/components/ArtistAvatar";
import { useContext } from "react";
import ArtistLink, { ArtistContext } from "@/components/ArtistLink";
import { Camera, Clock, Eye, EyeOff, GripVertical, Headphones, ListMusic, Mic, Music, Pencil, X } from "lucide-react";
import Avatar from "@/components/Avatar";
import { openTrackMenu } from "@/components/TrackMenu";
import { useRef, useState } from "react";
import type { Track } from "@/types";
import { cn } from "@/lib/utils";
import { useActions } from "@/lib/actions";
import { PROFILE_MODULES, type Profile, type ProfileModule } from "@/lib/profile";
import type { PlaysApi } from "@/lib/usePlays";
import { Backdrop } from "@/components/Modal";
import { PlaylistArt } from "@/components/CollectionArt";

interface Props {
  profile: Profile;
  plays: PlaysApi;
  pinnedPlaylists: string[];
  nowPlaying: Track | null;
  onClose: () => void;
}

const TITLES: Record<ProfileModule, string> = {
  topTracks: "Top tracks",
  topArtists: "Top artists",
  recent: "Recent",
  playlists: "Pinned playlists",
  nowPlaying: "Now playing",
};

function Empty({ icon: Icon, title, hint, children }: { icon: typeof Clock; title: string; hint: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <span className="w-12 h-12 shrink-0 rounded-lg bg-elevated text-muted flex items-center justify-center">
        <Icon size={18} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-medium">{title}</span>
        <span className="block text-[12px] text-muted mt-0.5">{hint}</span>
      </span>
      {children}
    </div>
  );
}

function Line({ cover, title, sub, onClick, track, artist }: { artist?: boolean; cover: string; title: string; sub: React.ReactNode; onClick?: () => void; track?: Track }) {
  const body = (
    <>
      {artist ? <ArtistAvatar name={title} className="w-10 h-10 text-sm" /> : <PlaylistArt cover={cover} className="w-10 h-10 rounded-lg shrink-0" />}
      <span className="min-w-0">
        <span className="block text-[13px] font-medium truncate">{title}</span>
        <span className="block text-[12px] text-muted truncate">{sub}</span>
      </span>
    </>
  );
  const cls = "w-full flex items-center gap-3 p-1 rounded-lg text-left";
  return onClick ? (
    <button onClick={onClick} onContextMenu={track && ((e) => openTrackMenu(e, track))} className={cn(cls, "hover:bg-hover")}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export default function ProfileModal({ profile, plays, pinnedPlaylists, nowPlaying, onClose }: Props) {
  const openArtist = useContext(ArtistContext);
  const { play, playlists, navigate } = useActions();
  const [editing, setEditing] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [pictureError, setPictureError] = useState("");
  const changePicture = async (file: File | null) => {
    setUploading(true);
    setPictureError("");
    try {
      await profile.setPicture(file);
    } catch (err) {
      setPictureError(err instanceof Error ? err.message : "That didn't work. Try again.");
    } finally {
      setUploading(false);
    }
  };
  const [name, setName] = useState(profile.displayName);
  const [dragging, setDragging] = useState<ProfileModule | null>(null);
  const hidden = PROFILE_MODULES.filter((m) => !profile.shown.includes(m));
  const pinned = playlists.filter((p) => pinnedPlaylists.includes(p.id));

  const move = (m: ProfileModule, show: boolean, before?: ProfileModule) => {
    const rest = profile.shown.filter((x) => x !== m);
    if (show) rest.splice(before && before !== m ? rest.indexOf(before) : rest.length, 0, m);
    profile.update({ shown: rest });
  };
  const times = (n: number) => `${n} ${n === 1 ? "play" : "plays"}`;

  const content = (m: ProfileModule) => {
    switch (m) {
      case "topTracks":
        return plays.topTracks.length ? (
          plays.topTracks.map((p) => (
            <Line key={p.track.id} cover={p.track.cover} title={p.track.title} sub={<><ArtistLink name={p.track.artist} /> · {times(p.count)}</>} onClick={() => play(p.track, "play")} track={p.track} />
          ))
        ) : (
          <Empty icon={Music} title="No top tracks yet" hint="Listen to a few songs and your favourites show up here" />
        );
      case "topArtists":
        return plays.topArtists.length ? (
          plays.topArtists.map((a) => <Line artist key={a.name} cover={a.cover} title={a.name} sub={times(a.count)} onClick={() => openArtist(a.name)} />)
        ) : (
          <Empty icon={Mic} title="No top artists yet" hint="The artists you play most will gather here" />
        );
      case "recent":
        return plays.recent.length ? (
          plays.recent.slice(0, 5).map((t) => <Line key={t.id} cover={t.cover} title={t.title} sub={<ArtistLink name={t.artist} />} onClick={() => play(t, "play")} track={t} />)
        ) : (
          <Empty icon={Clock} title="Nothing played yet" hint="Your latest tracks will show up here" />
        );
      case "playlists":
        return pinned.length ? (
          pinned.map((p) => (
            <Line key={p.id} cover={p.cover} title={p.name} sub={`${p.trackCount} songs`} onClick={() => navigate({ view: "collection", id: p.id })} />
          ))
        ) : (
          <Empty icon={ListMusic} title="No pinned playlists" hint="Open a playlist and press the pin">
            <button onClick={() => navigate({ view: "library" })} className="btn">
              Open library
            </button>
          </Empty>
        );
      case "nowPlaying":
        return nowPlaying ? (
          <Line cover={nowPlaying.cover} title={nowPlaying.title} sub={<ArtistLink name={nowPlaying.artist} />} />
        ) : (
          <Empty icon={Headphones} title="Nothing playing" hint="Press play and it shows up here" />
        );
    }
  };

  const card = (m: ProfileModule, shown: boolean) => (
    <div
      key={m}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", m);
        setDragging(m);
      }}
      onDragEnd={() => setDragging(null)}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        if (!shown || !dragging) return;
        e.preventDefault();
        e.stopPropagation();
        if (dragging !== m) move(dragging, true, m);
      }}
      className={cn("vira-profile-card group break-inside-avoid mb-3 rounded-xl bg-modal p-3 cursor-grab", dragging === m && "opacity-40")}
    >
      <div className="flex items-center justify-between mb-2.5">
        <h3 className="text-[17px] font-semibold tracking-[-0.02em] text-primary/80">{TITLES[m]}</h3>
        <span className="flex items-center text-muted">
          <button onClick={() => move(m, !shown)} aria-label={`${shown ? "Hide" : "Show"} ${TITLES[m]}`} title={shown ? "Hide" : "Show"} className="icon-btn w-7 h-7">
            {shown ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
          <GripVertical size={15} aria-hidden="true" />
        </span>
      </div>
      {content(m)}
    </div>
  );

  const zone = (show: boolean) => ({
    onDragOver: (e: React.DragEvent) => e.preventDefault(),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      if (dragging) move(dragging, show);
      setDragging(null);
    },
  });
  const zoneClass = cn("rounded-xl border border-dashed p-3 transition-colors", dragging ? "border-accent bg-accent-soft" : "border-[color:var(--border-subtle)]");

  return (
    <Backdrop onClose={onClose} label="Your profile" blur={false} className="items-center justify-center p-6">
      <div className="vira-profile relative w-full max-w-[820px] max-h-[86vh] overflow-y-auto rounded-2xl bg-surface p-5 shadow-dialog animate-scale-in">
        <div className="flex items-start gap-4">
          <div className="shrink-0 flex flex-col items-center gap-1">
            <button
              onClick={() => picker.current?.click()}
              disabled={uploading}
              title="Change profile picture"
              aria-label="Change profile picture"
              className="group relative w-[72px] h-[72px] rounded-xl overflow-hidden bg-elevated-2 text-[26px] font-medium"
            >
              <Avatar src={profile.avatar} initial={profile.initial} className="w-full h-full" />
              <span className={cn("absolute inset-0 flex items-center justify-center bg-black/45 text-white transition-opacity", uploading ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100")}>
                {uploading ? <span className="w-5 h-5 rounded-full border-2 border-white/40 border-t-white animate-spin" /> : <Camera size={20} />}
              </span>
            </button>
            {profile.avatar && !uploading && (
              <button onClick={() => changePicture(null)} className="text-[11px] text-muted hover:text-primary">
                Remove
              </button>
            )}
            <input
              ref={picker}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) changePicture(file);
              }}
            />
          </div>
          <div className="min-w-0 flex-1 pt-1">
            {editing ? (
              <form
                className="flex gap-2 max-w-[400px] h-[42px] items-center"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!name.trim()) return;
                  profile.update({ displayName: name.trim() });
                  setEditing(false);
                }}
              >
                <input autoFocus value={name} maxLength={40} onChange={(e) => setName(e.target.value)} aria-label="Display name" className="field" />
                <button type="submit" disabled={!name.trim()} className="btn btn-accent">
                  Save
                </button>
              </form>
            ) : (
              <h2 className="text-[34px] leading-[42px] font-bold tracking-[-0.04em] truncate">{profile.displayName}</h2>
            )}
            <p className="text-[14px] text-muted mt-1">@{profile.handle}</p>
            {pictureError && <p role="alert" className="text-[12px] text-[color:var(--danger,#e5484d)] mt-1">{pictureError}</p>}
          </div>
          <button
            onClick={() => {
              setName(profile.displayName);
              setEditing((v) => !v);
            }}
            className="btn"
          >
            {editing ? (
              "Cancel"
            ) : (
              <>
                <Pencil size={14} /> Edit profile
              </>
            )}
          </button>
          <button onClick={onClose} aria-label="Close profile" className="icon-btn -ml-2">
            <X size={17} />
          </button>
        </div>

        <div className={cn(zoneClass, "mt-6")} {...zone(true)}>
          {profile.shown.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-muted">Drag a module up from Hidden to show it here</p>
          ) : (
            <div className="columns-2 gap-3 -mb-3">{profile.shown.map((m) => card(m, true))}</div>
          )}
        </div>

        {hidden.length > 0 && (
          <div className={cn(zoneClass, "mt-5")} {...zone(false)}>
            <h3 className="flex items-center gap-2 text-[18px] font-semibold tracking-[-0.02em] mb-3">
              <EyeOff size={18} /> Hidden
            </h3>
            <div className="columns-2 gap-3 -mb-3">{hidden.map((m) => card(m, false))}</div>
          </div>
        )}
      </div>
    </Backdrop>
  );
}
