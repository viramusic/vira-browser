import ArtistLink from "@/components/ArtistLink";
import { Check, ChevronLeft, ChevronRight, ListPlus, Play, SlidersHorizontal } from "lucide-react";
import TrackArt from "@/components/TrackArt";
import { useEffect, useRef, useState } from "react";
import WaveCanvas from "@/components/WaveCanvas";
import Modal from "@/components/Modal";
import Toggle, { Segmented } from "@/components/Toggle";
import { openTrackMenu } from "@/components/TrackMenu";
import TrackRow from "@/components/TrackRow";
import { AlbumCardSkeleton, TrackRowSkeleton } from "@/components/Skeleton";
import { mockTracks } from "@/lib/mockData";
import type { AppConfig, Track, WaveConfig } from "@/types";
import { cn } from "@/lib/utils";
import { getOnboardingState, searchJamendoTracks } from "@/lib/viraApi";
import { getTrendingTracks } from "@/lib/musicApi";
import { useActions } from "@/lib/actions";
import { useLayout } from "@/lib/layout";
import { cachedMixes, loadMixes, type Mix, type MixSeed } from "@/lib/mixes";

interface Props {
  config: AppConfig;
  isPlaying: boolean;
  localTracks: Track[];
  recentTracks: Track[];
  onApplyWaveConfig: (wave: WaveConfig) => Promise<void>;
  userId: string | null;
  mixSeeds: MixSeed[];
  /** Saves a mix to Library as a playlist; resolves when it's saved. */
  onSaveMix: (mix: Mix) => Promise<void>;
}

const styleOptions: Array<{ id: WaveConfig["style"]; label: string }> = [
  { id: "auto", label: "Auto" },
  { id: "chill", label: "Chill" },
  { id: "energetic", label: "Energetic" },
  { id: "focus", label: "Focus" },
  { id: "melancholic", label: "Melancholic" },
];

const discoveryOptions: Array<{ id: WaveConfig["discovery"]; label: string; hint: string }> = [
  { id: "familiar", label: "Familiar", hint: "More of what you already love." },
  { id: "balanced", label: "Balanced", hint: "A comfortable mix of known and new." },
  { id: "fresh", label: "Fresh", hint: "Mostly new discoveries." },
];

const HINT_KEY = "vira.waveHint.dismissed";
const ROW_SIZE = 12;

/** The second half is drawn in the accent colour. */
type Title = [string, string];
type Section = { key: string; title: Title; tracks: Track[] };

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter(Boolean) : []);

/** Rows built from what the user picked during onboarding. */
async function loadForYou(): Promise<Section[]> {
  const prefs = await getOnboardingState().then((s) => s.musicPreferences || {}).catch(() => ({}) as any);
  const artists = strings(prefs.artists).slice(0, 2);
  const mix = [strings(prefs.genres)[0], strings(prefs.moods)[0]].filter(Boolean).join(" ");

  const sections: Section[] = [];
  const seen = new Set<string>();
  const push = (key: string, title: Title, tracks: Track[]) => {
    const unique = tracks.filter((t) => {
      const k = `${t.title}__${t.artist}`.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    if (unique.length > 0) sections.push({ key, title, tracks: unique.slice(0, ROW_SIZE) });
  };
  const find = (q: string) => searchJamendoTracks(q, ROW_SIZE).catch(() => [] as Track[]);

  const byArtist = await Promise.all(artists.map(find));
  artists.forEach((a, i) => push(`artist:${a}`, ["Because you like", a], byArtist[i]));
  if (sections.length < 2 && mix) push("taste", ["Based on", "your taste"], await find(mix));
  if (sections.length === 0) push("starter", ["Start", "listening"], await find("popular"));
  return sections;
}

function SectionTitle({ title }: { title: Title }) {
  if (useLayout() === "studio") {
    return (
      <h2 className="display text-[22px] leading-tight text-primary truncate">
        {title[0]} {title[1]}
      </h2>
    );
  }
  return (
    <h2 className="wide text-[26px] leading-tight font-medium tracking-[-0.03em] text-primary truncate">
      {title[0]} <span className="text-accent">{title[1]}</span>
    </h2>
  );
}

function CoverRow({ title, tracks }: { title: Title; tracks: Track[] }) {
  const { play } = useActions();
  const studio = useLayout() === "studio";
  const ref = useRef<HTMLDivElement>(null);
  const scroll = (dir: number) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.8, behavior: "smooth" });
  return (
    <section className="mt-10">
      <div className="flex items-center justify-between gap-4 mb-4 pr-6">
        <SectionTitle title={title} />
        <div className="flex shrink-0">
          <button className="icon-btn" aria-label={`Scroll ${title.join(" ")} left`} onClick={() => scroll(-1)}>
            <ChevronLeft size={18} />
          </button>
          <button className="icon-btn" aria-label={`Scroll ${title.join(" ")} right`} onClick={() => scroll(1)}>
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
      <div
        ref={ref}
        className="flex gap-6 overflow-x-auto no-scrollbar -ml-1 pl-1 py-1 pr-10"
        style={{ maskImage: "linear-gradient(90deg, #000 calc(100% - 48px), transparent)" }}
      >
        {tracks.map((t, i) => (
          <button key={`${t.id}-${i}`} onClick={() => play(t, "play")} onContextMenu={(e) => openTrackMenu(e, t)} className="vira-card group w-[176px] shrink-0 text-left rounded-lg">
            <span className={cn("vira-card-cover relative block aspect-square overflow-hidden bg-elevated", studio ? "rounded-[8px] shadow-[0_2px_10px_rgba(0,0,0,0.12)]" : "rounded-lg")}>
              <TrackArt cover={t.cover} className="w-full h-full" />
              <span className="btn-accent absolute bottom-2 right-2 w-10 h-10 rounded-full flex items-center justify-center shadow-lg opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-all">
                <Play size={16} fill="currentColor" className="ml-0.5" />
              </span>
            </span>
            <span className="block mt-2.5 text-[14px] font-medium text-primary truncate">{t.title}</span>
            <span className="block mt-0.5 text-[13px] text-muted truncate"><ArtistLink name={t.artist} /></span>
          </button>
        ))}
      </div>
    </section>
  );
}

/** "My Mixes": a playlist per most-played artist, their songs mixed with similar artists. */
function MixesRow({ userId, seeds, onSave }: { userId: string | null; seeds: MixSeed[]; onSave: (mix: Mix) => Promise<void> }) {
  const { playTracks, navigate } = useActions();
  const studio = useLayout() === "studio";
  const [mixes, setMixes] = useState<Mix[]>(() => cachedMixes(userId));
  const [saved, setSaved] = useState<Record<string, "saving" | "saved">>({});
  // Checked again when the top artists change, not on every play.
  const artists = seeds.map((s) => s.artist).join("|");
  const seedsRef = useRef(seeds);
  seedsRef.current = seeds;
  useEffect(() => {
    if (!artists && !userId) return;
    let cancelled = false;
    void loadMixes(userId, seedsRef.current).then((m) => {
      if (!cancelled) setMixes(m);
    });
    return () => {
      cancelled = true;
    };
  }, [userId, artists]);

  if (mixes.length === 0) return null;
  const save = async (mix: Mix) => {
    setSaved((s) => ({ ...s, [mix.id]: "saving" }));
    try {
      await onSave(mix);
      setSaved((s) => ({ ...s, [mix.id]: "saved" }));
    } catch {
      setSaved(({ [mix.id]: _, ...rest }) => rest);
    }
  };
  return (
    <section className="mt-10">
      <div className="mb-4 pr-6">
        <SectionTitle title={["My", "Mixes"]} />
      </div>
      <div className="flex gap-6 overflow-x-auto no-scrollbar -ml-1 pl-1 py-1 pr-10">
        {mixes.map((m) => {
          const others = [...new Set(m.tracks.map((t) => t.artist).filter((a) => a !== m.artist))].slice(0, 3);
          return (
            <div key={m.id} className="vira-card group w-[176px] shrink-0">
              <div role="link" tabIndex={0} onClick={() => navigate({ view: "collection", id: m.id })} onKeyDown={(e) => e.key === "Enter" && navigate({ view: "collection", id: m.id })} aria-label={`Open ${m.name}`} className="block w-full text-left cursor-pointer">
                <span className={cn("vira-mix-cover relative block aspect-square overflow-hidden bg-elevated", studio ? "rounded-[8px] shadow-[0_2px_10px_rgba(0,0,0,0.12)]" : "rounded-lg")}>
                  <TrackArt cover={m.cover} className="w-full h-full" />
                  <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
                  <span className="absolute left-3 right-3 bottom-3 text-white">
                    <span className="block text-[11px] font-semibold uppercase tracking-wide opacity-80">Mix</span>
                    <span className="block text-[18px] font-bold leading-tight truncate">{m.artist}</span>
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      playTracks(m.tracks, 0);
                    }}
                    aria-label={`Play ${m.name}`}
                    className="btn-accent absolute top-2 right-2 w-10 h-10 rounded-full flex items-center justify-center shadow-lg opacity-0 -translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 focus-visible:opacity-100 transition-all"
                  >
                    <Play size={16} fill="currentColor" className="ml-0.5" />
                  </button>
                </span>
              </div>
              <div className="mt-2.5 flex items-start gap-1">
                <div className="min-w-0 flex-1">
                  <div className="text-[14px] font-medium text-primary truncate">{m.name}</div>
                  <div className="mt-0.5 text-[13px] text-muted line-clamp-2">
                    {others.length ? `With ${others.join(", ")}` : `${m.tracks.length} songs`}
                  </div>
                </div>
                <button
                  onClick={() => void save(m)}
                  disabled={!!saved[m.id]}
                  className="icon-btn shrink-0"
                  aria-label={saved[m.id] === "saved" ? `${m.name} saved to Library` : `Save ${m.name} as a playlist`}
                  title={saved[m.id] === "saved" ? "Saved to Library" : "Save as playlist"}
                >
                  {saved[m.id] === "saved" ? <Check size={16} className="text-accent" /> : <ListPlus size={16} />}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** Morning, afternoon or tonight, by the clock. */
function partOfDay(): string {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return "Morning";
  if (h >= 12 && h < 18) return "Afternoon";
  return "Tonight's";
}

const glow = (size: string, at: string, strength: number) =>
  `radial-gradient(${size} at ${at}, color-mix(in srgb, var(--accent-strong) ${strength}%, transparent), transparent)`;

export default function HomeView({ config, isPlaying, localTracks, recentTracks, onApplyWaveConfig, userId, mixSeeds, onSaveMix }: Props) {
  const { play } = useActions();
  const layout = useLayout();
  const [configureOpen, setConfigureOpen] = useState(false);
  const [draft, setDraft] = useState<WaveConfig>(config.wave);
  const [hint, setHint] = useState(() => !localStorage.getItem(HINT_KEY));
  const [forYou, setForYou] = useState<Section[] | null>(null);
  const [trending, setTrending] = useState<{ title: Title; tracks: Track[] } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadForYou().then((s) => {
      if (!cancelled) setForYou(s);
    });
    void getTrendingTracks(12)
      .catch(() => [] as Track[])
      .then((tracks) => {
        if (cancelled) return;
        // Offline, the bundled demo songs stand in, under an honest name.
        setTrending(tracks.length ? { title: ["Trending", "right now"], tracks } : { title: ["Demo", "songs"], tracks: mockTracks });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const dismissHint = () => {
    localStorage.setItem(HINT_KEY, "1");
    setHint(false);
  };
  const openConfigure = () => {
    setDraft(config.wave);
    setConfigureOpen(true);
    dismissHint();
  };
  const playWave = () => {
    const pick = recentTracks[0] || forYou?.[0]?.tracks[0] || trending?.tracks[0] || localTracks[0] || mockTracks[0];
    if (pick) play(pick, "play");
  };
  const saveWave = async () => {
    await onApplyWaveConfig(draft);
    setConfigureOpen(false);
  };

  return (
    <div className="h-full overflow-y-auto overflow-x-hidden">
      <div className="relative pl-6 pb-10">
        {layout === "classic" && (
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-[520px] pointer-events-none opacity-55"
            style={{
              background: [glow("38% 60%", "34% 18%", 42), glow("46% 46%", "62% 46%", 38), glow("22% 60%", "100% 12%", 46), glow("30% 40%", "4% 70%", 22)].join(","),
              maskImage: "linear-gradient(#000 45%, transparent)",
            }}
          />
        )}

        <section className="vira-wave relative pt-7 min-h-[212px] max-md:pt-5 max-md:min-h-0">
          <WaveCanvas playing={isPlaying} className="absolute right-6 top-3 w-[38%] max-w-[420px] h-[190px] text-accent" />
          {layout === "studio" ? (
            <>
              <h1 className="display relative text-[34px] text-primary leading-tight">Home</h1>
              <p className="relative mt-5 text-[12px] font-semibold uppercase tracking-wide text-muted">Your station</p>
              <h2 className="display relative mt-1 text-[22px] text-primary">{partOfDay()} drift</h2>
              <p className="relative mt-3 text-[13px] text-muted">An endless mix tuned to what you've been playing.</p>
            </>
          ) : (
            <h1 className="wide relative font-bold tracking-[-0.045em] text-primary leading-[0.92]">
              <span className="block text-[50px] max-md:text-[40px]">My</span>
              <span className="block text-[78px] max-md:text-[62px] text-accent">Wave</span>
            </h1>
          )}
          <div className="relative mt-5 flex items-center gap-2">
            <button onClick={playWave} className="btn btn-accent w-[132px]">
              <Play size={14} fill="currentColor" /> Play
            </button>
            <button onClick={openConfigure} aria-label="Configure My Wave" title="Configure My Wave" className="btn w-[52px] px-0">
              <SlidersHorizontal size={15} />
            </button>
            {hint && (
              <div className="ml-1 h-8 flex items-center rounded-lg bg-panel text-[13px] px-3 gap-2.5 max-md:hidden">
                <button onClick={openConfigure} className="font-medium text-primary">
                  <span className="text-accent font-semibold">New!</span> Set the mood of your wave
                </button>
                <span className="w-px h-3.5 bg-[color:var(--border-strong)]" />
                <button onClick={dismissHint} className="text-muted hover:text-primary">
                  Hide
                </button>
              </div>
            )}
          </div>
        </section>

        <div className="relative">
          {forYou === null && (
            <div className="mt-10 flex gap-6 overflow-hidden" aria-label="Loading your picks">
              {Array.from({ length: 7 }, (_, i) => (
                <div key={i} className="w-[176px] shrink-0">
                  <AlbumCardSkeleton index={i} />
                </div>
              ))}
            </div>
          )}
          <MixesRow userId={userId} seeds={mixSeeds} onSave={onSaveMix} />
          {forYou?.map((s) => <CoverRow key={s.key} title={s.title} tracks={s.tracks} />)}
          {recentTracks.length > 0 && <CoverRow title={["Recently", "played"]} tracks={recentTracks.slice(0, ROW_SIZE)} />}

          <section className="mt-10 pr-6">
            {trending && <SectionTitle title={trending.title} />}
            <div className="mt-3 -mx-2 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-x-4">
              {trending
                ? trending.tracks.map((t) => <TrackRow key={t.id} track={t} />)
                : Array.from({ length: 6 }, (_, i) => <TrackRowSkeleton key={i} index={i} />)}
            </div>
          </section>
        </div>
      </div>

      <Modal open={configureOpen} title="Configure My Wave" onClose={() => setConfigureOpen(false)}>
        <div className="space-y-6">
          <div>
            <div className="text-[13px] font-medium text-primary mb-2">Style</div>
            <div className="flex flex-wrap gap-2">
              {styleOptions.map((o) => (
                <button
                  key={o.id}
                  aria-pressed={draft.style === o.id}
                  onClick={() => setDraft((w) => ({ ...w, style: o.id }))}
                  className={cn("btn", draft.style === o.id && "btn-accent")}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="text-[13px] font-medium text-primary mb-2">Discovery</div>
            <Segmented
              label="Discovery"
              value={draft.discovery}
              options={discoveryOptions}
              onChange={(discovery) => setDraft((w) => ({ ...w, discovery }))}
            />
            <p className="text-[12px] text-muted mt-2">{discoveryOptions.find((o) => o.id === draft.discovery)?.hint}</p>
          </div>
          <div className="flex items-center justify-between gap-6">
            <div>
              <div className="text-[13px] font-medium text-primary">Smart Queue</div>
              <div className="text-[12px] text-muted mt-0.5">Add similar songs based on what's playing.</div>
            </div>
            <Toggle checked={draft.smartQueue} onChange={(v) => setDraft((w) => ({ ...w, smartQueue: v }))} label="Smart Queue" />
          </div>
          <div className="flex items-center justify-between gap-6">
            <div>
              <div className="text-[13px] font-medium text-primary">Autoplay</div>
              <div className="text-[12px] text-muted mt-0.5">Keep the music going when the queue ends.</div>
            </div>
            <Toggle checked={draft.autoplaySimilar} onChange={(v) => setDraft((w) => ({ ...w, autoplaySimilar: v }))} label="Autoplay" />
          </div>
          <div className="flex justify-end gap-2">
            <button onClick={() => setConfigureOpen(false)} className="btn">
              Cancel
            </button>
            <button onClick={() => void saveWave()} className="btn btn-accent">
              Save
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
