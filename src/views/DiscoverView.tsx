import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, Play } from "lucide-react";
import ArtistAvatar from "@/components/ArtistAvatar";
import ArtistLink, { AlbumContext, ArtistContext } from "@/components/ArtistLink";
import { AlbumCardSkeleton } from "@/components/Skeleton";
import TrackArt from "@/components/TrackArt";
import TrackRow from "@/components/TrackRow";
import { useActions } from "@/lib/actions";
import { ago, loadSuggestions, type NewRelease, type SuggestedArtist, type Suggestions } from "@/lib/discover";
import { useLayout } from "@/lib/layout";
import type { MixSeed } from "@/lib/mixes";
import { cn } from "@/lib/utils";

type Props = { seeds: MixSeed[]; userId: string | null };

/** `found` is undefined while loading, and null when there's nothing to go on yet. */
export function useSuggestions({ seeds, userId }: Props) {
  const [found, setFound] = useState<Suggestions | null | undefined>();
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  // Asked again when the top artists change, not on every play.
  const artists = seeds.map((s) => s.artist).join("|");
  const latest = useRef(seeds);
  latest.current = seeds;
  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    loadSuggestions(latest.current, !!userId).then(
      (s) => !cancelled && setFound(s),
      () => !cancelled && setFailed(true),
    );
    return () => {
      cancelled = true;
    };
  }, [artists, userId, tries]);
  return { found, failed, retry: () => setTries((n) => n + 1) };
}

export function ReleaseCard({ release, className }: { release: NewRelease; className?: string }) {
  const open = useContext(AlbumContext);
  const studio = useLayout() === "studio";
  const kind = release.kind === "ep" ? "EP" : release.kind === "single" ? "Single" : "Album";
  return (
    <div className={cn("vira-card group min-w-0", className)}>
      <button onClick={() => open(release)} aria-label={`Open ${release.title} by ${release.artist.name}`} className="block w-full text-left">
        <TrackArt cover={release.cover} className={cn("vira-card-cover w-full aspect-square bg-elevated transition-opacity group-hover:opacity-85", studio ? "rounded-[8px]" : "rounded-lg")} />
        <span className="vira-card-title block mt-2.5 text-[14px] font-medium text-primary truncate group-hover:underline">{release.title}</span>
      </button>
      <div className="vira-card-artist mt-0.5 text-[13px] text-muted truncate">
        <ArtistLink name={release.artist.name} />
      </div>
      <div className="mt-0.5 text-[12px] text-muted truncate">
        {kind} · {ago(release.date)}
      </div>
    </div>
  );
}

function ArtistCard({ artist }: { artist: SuggestedArtist }) {
  const open = useContext(ArtistContext);
  return (
    <button onClick={() => open(artist.name, artist.id)} className="vira-card group min-w-0 text-center" aria-label={`Open ${artist.name}`}>
      <ArtistAvatar name={artist.name} image={artist.image} className="w-full text-xl transition-opacity group-hover:opacity-85" />
      <span className="vira-card-title block mt-2.5 text-[14px] font-medium truncate group-hover:underline">{artist.name}</span>
      <span className="vira-card-artist block mt-0.5 text-[12px] text-muted truncate">Like {artist.like}</span>
    </button>
  );
}

const names = (list: string[]) => (list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`);
const grid = "mt-4 grid gap-x-5 gap-y-6 grid-cols-[repeat(auto-fill,minmax(136px,1fr))]";

/** Music picked from what someone plays: new releases, artists like theirs, and songs. */
export default function DiscoverView(props: Props) {
  const { found, failed, retry } = useSuggestions(props);
  const { playTracks, navigate } = useActions();
  const layout = useLayout();
  const [picked, setPicked] = useState<string | null>(null);
  const [allReleases, setAllReleases] = useState(false);
  const genre = found && picked && found.genres.includes(picked) ? picked : null;
  const show = useMemo(() => {
    const fits = (x: { genre: string }) => !genre || x.genre === genre;
    return { releases: found?.releases.filter(fits) ?? [], artists: found?.artists.filter(fits) ?? [], songs: found?.songs.filter(fits) ?? [] };
  }, [found, genre]);
  const heading = cn("vira-heading text-primary leading-tight", layout === "studio" ? "display text-[22px]" : layout === "float" ? "wide text-[26px] font-medium tracking-[-0.03em]" : "text-[19px] font-bold tracking-[-0.02em]");
  const empty = found === null || (found && !found.artists.length && !found.releases.length && !found.songs.length);

  return (
    <div className="h-full overflow-y-auto overflow-x-hidden">
      <div className="vira-discover px-6 pt-6 pb-12 max-md:px-5">
        <h1 className={cn("vira-page-title text-primary", layout === "studio" ? "display text-[34px]" : "wide text-[36px] max-md:text-[30px] font-bold leading-[1.02] tracking-[-0.045em]")}>Suggested for you</h1>
        {found && !empty && <p className="mt-2 text-[14px] text-muted">Because you listen to {names(found.from)}.</p>}

        {found && found.genres.length > 1 && (
          <div role="group" aria-label="Genres" className="mt-5 flex flex-wrap gap-2">
            {[null, ...found.genres].map((g) => (
              <button key={g ?? "all"} aria-pressed={genre === g} onClick={() => setPicked(g)} className={cn("btn", genre === g && "btn-accent")}>
                {g ?? "All"}
              </button>
            ))}
          </div>
        )}

        {failed && !found ? (
          <div className="py-20 text-center text-[14px] text-muted" role="status">
            Couldn't load your suggestions.
            <button onClick={retry} className="btn mt-4 mx-auto">Try again</button>
          </div>
        ) : found === undefined ? (
          <div className={cn(grid, "mt-8")} role="status" aria-label="Loading your suggestions">
            {Array.from({ length: 12 }, (_, i) => <AlbumCardSkeleton key={i} index={i} />)}
          </div>
        ) : empty ? (
          <div className="py-20 text-center text-[14px] text-muted">
            Play a few songs you like, and this page fills up with music like them.
            <button onClick={() => navigate({ view: "home" })} className="btn btn-accent mt-4 mx-auto">Go to Home</button>
          </div>
        ) : (
          <>
            {show.releases.length > 0 && (
              <section className="vira-discover-releases mt-9">
                <div className="flex items-center justify-between gap-4">
                  <h2 className={heading}>New releases</h2>
                  {show.releases.length > 12 && (
                    <button onClick={() => setAllReleases((v) => !v)} className="text-[13px] font-medium text-accent">
                      {allReleases ? "Show less" : "Show all"}
                    </button>
                  )}
                </div>
                <div className={grid}>
                  {(allReleases ? show.releases : show.releases.slice(0, 12)).map((r) => <ReleaseCard key={r.id} release={r} />)}
                </div>
              </section>
            )}
            {show.artists.length > 0 && (
              <section className="vira-discover-artists mt-11">
                <h2 className={heading}>Artists you might like</h2>
                <div className={grid}>
                  {show.artists.map((a) => <ArtistCard key={a.id} artist={a} />)}
                </div>
              </section>
            )}
            {show.songs.map((s) => (
              <section key={s.like} className="vira-discover-songs mt-11">
                <div className="flex items-center justify-between gap-4">
                  <h2 className={cn(heading, "min-w-0 truncate")}>More like {s.like}</h2>
                  <button onClick={() => playTracks(s.tracks, 0)} aria-label={`Play songs like ${s.like}`} className="btn shrink-0">
                    <Play size={13} fill="currentColor" /> Play
                  </button>
                </div>
                <div className="mt-3 -mx-2 grid grid-cols-1 md:grid-cols-2 gap-x-4">
                  {s.tracks.map((t, i) => <TrackRow key={t.id} track={t} onPlay={() => playTracks(s.tracks, i)} />)}
                </div>
              </section>
            ))}
            {genre && !show.releases.length && !show.artists.length && !show.songs.length && <p className="py-16 text-center text-[14px] text-muted">Nothing in {genre} right now.</p>}
          </>
        )}
      </div>
    </div>
  );
}

/** Home's way in: the newest releases, and a link to the page. */
export function SuggestedRow({ title, ...props }: Props & { title: React.ReactNode }) {
  const { found } = useSuggestions(props);
  const { navigate } = useActions();
  if (!found || (!found.releases.length && !found.artists.length)) return null;
  const go = () => navigate({ view: "discover" });
  return (
    <section className="vira-suggested relative mt-10">
      <div className="flex items-center justify-between gap-4 mb-4 pr-6">
        <div className="min-w-0">{title}</div>
        <button onClick={go} className="btn shrink-0">
          See all <ChevronRight size={15} />
        </button>
      </div>
      <div className="vira-row flex gap-6 overflow-x-auto no-scrollbar -ml-1 pl-1 py-1 pr-10" style={{ maskImage: "linear-gradient(90deg, #000 calc(100% - 48px), transparent)" }}>
        {found.releases.length
          ? found.releases.slice(0, 12).map((r) => <ReleaseCard key={r.id} release={r} className="w-[176px] shrink-0" />)
          : found.artists.slice(0, 12).map((a) => <div key={a.id} className="w-[150px] shrink-0"><ArtistCard artist={a} /></div>)}
      </div>
    </section>
  );
}
