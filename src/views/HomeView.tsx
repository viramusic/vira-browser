import ArtistLink from "@/components/ArtistLink";
import { Check, ChevronLeft, ChevronRight, ListPlus, Loader2, Play, SlidersHorizontal } from "lucide-react";
import TrackArt from "@/components/TrackArt";
import { SuggestedRow } from "@/views/DiscoverView";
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
import { moodTracks } from "@/lib/moods";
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
  const layout = useLayout();
  if (layout === "classic") {
    return (
      <h2 className="vira-heading text-[19px] leading-tight font-bold tracking-[-0.02em] text-primary truncate">
        {title[0]} {title[1].toLowerCase() === title[1] || title[1] === "Mixes" ? title[1].toLowerCase() : title[1]}
      </h2>
    );
  }
  if (layout === "studio") {
    return (
      <h2 className="vira-heading display text-[22px] leading-tight text-primary truncate">
        {title[0]} {title[1]}
      </h2>
    );
  }
  return (
    <h2 className="vira-heading wide text-[26px] leading-tight font-medium tracking-[-0.03em] text-primary truncate">
      {title[0]} <span className="text-accent">{title[1]}</span>
    </h2>
  );
}

function CoverRow({ title, tracks, name }: { title: Title; tracks: Track[]; name: string }) {
  const { play } = useActions();
  const studio = useLayout() === "studio";
  const ref = useRef<HTMLDivElement>(null);
  const scroll = (dir: number) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.8, behavior: "smooth" });
  return (
    <section className={`${name} relative mt-10`}>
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
        className="vira-row flex gap-6 overflow-x-auto no-scrollbar -ml-1 pl-1 py-1 pr-10"
        style={{ maskImage: "linear-gradient(90deg, #000 calc(100% - 48px), transparent)" }}
      >
        {tracks.map((t, i) => (
          <button key={`${t.id}-${i}`} onClick={() => play(t, "play")} onContextMenu={(e) => openTrackMenu(e, t)} className="vira-card group w-[176px] shrink-0 text-left rounded-lg">
            <span className={cn("vira-card-cover relative block aspect-square overflow-hidden bg-elevated", studio ? "rounded-[8px] shadow-[0_2px_10px_rgba(0,0,0,0.12)]" : "rounded-lg")}>
              <TrackArt cover={t.cover} className="w-full h-full" />
              <span className="vira-card-play btn-accent absolute bottom-2 right-2 w-10 h-10 rounded-full flex items-center justify-center shadow-lg opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-all">
                <Play size={16} fill="currentColor" className="ml-0.5" />
              </span>
            </span>
            <span className="vira-card-title block mt-2.5 text-[14px] font-medium text-primary truncate">{t.title}</span>
            <span className="vira-card-artist block mt-0.5 text-[13px] text-muted truncate"><ArtistLink name={t.artist} /></span>
          </button>
        ))}
      </div>
    </section>
  );
}

/** "My Mixes": a playlist per most-played artist, their songs mixed with similar artists. */
function MixesRow({ userId, seeds, onSave }: { userId: string | null; seeds: MixSeed[]; onSave: (mix: Mix) => Promise<void> }) {
  const { playTracks, navigate } = useActions();
  const layout = useLayout();
  const studio = layout === "studio";
  const classic = layout === "classic";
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
  const others = (m: Mix) => [...new Set(m.tracks.map((t) => t.artist).filter((a) => a !== m.artist))].slice(0, 3);
  const saveButton = (m: Mix) => (
    <button
      onClick={() => void save(m)}
      disabled={!!saved[m.id]}
      className="icon-btn shrink-0"
      aria-label={saved[m.id] === "saved" ? `${m.name} saved to Library` : `Save ${m.name} as a playlist`}
      title={saved[m.id] === "saved" ? "Saved to Library" : "Save as playlist"}
    >
      {saved[m.id] === "saved" ? <Check size={16} className="text-accent" /> : <ListPlus size={16} />}
    </button>
  );
  if (classic) {
    return (
      <section className="vira-mixes relative mt-9 pr-6">
        <SectionTitle title={["Your", "mixes"]} />
        <div className="vira-row mt-3.5 grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-2.5">
          {mixes.map((m) => (
            <div key={m.id} className="vira-card group relative flex items-center gap-3 p-2 pr-1.5 rounded-xl bg-surface hover:bg-elevated transition-colors">
              <button onClick={() => playTracks(m.tracks, 0)} aria-label={`Play ${m.name}`} className="vira-mix-cover vira-card-play relative z-10 w-16 h-16 shrink-0 rounded-lg overflow-hidden bg-elevated">
                <TrackArt cover={m.cover} className="w-full h-full" />
                <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-white opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
                  <Play size={20} fill="currentColor" />
                </span>
              </button>
              <button onClick={() => navigate({ view: "collection", id: m.id })} aria-label={`Open ${m.name}`} className="min-w-0 flex-1 text-left after:absolute after:inset-0 after:rounded-xl">
                <span className="vira-card-title block text-[14px] font-semibold truncate">{m.artist}</span>
                <span className="vira-card-artist block mt-0.5 text-[12.5px] text-muted truncate">{others(m).length ? `with ${others(m).join(", ")}` : `${m.tracks.length} songs`}</span>
              </button>
              <span className="relative z-10">{saveButton(m)}</span>
            </div>
          ))}
        </div>
      </section>
    );
  }
  return (
    <section className="vira-mixes relative mt-10">
      <div className="mb-4 pr-6">
        <SectionTitle title={["My", "Mixes"]} />
      </div>
      <div className="vira-row flex gap-6 overflow-x-auto no-scrollbar -ml-1 pl-1 py-1 pr-10">
        {mixes.map((m) => {
          return (
            <div key={m.id} className="vira-card group w-[176px] shrink-0">
              <div role="link" tabIndex={0} onClick={() => navigate({ view: "collection", id: m.id })} onKeyDown={(e) => e.key === "Enter" && navigate({ view: "collection", id: m.id })} aria-label={`Open ${m.name}`} className="block w-full text-left cursor-pointer">
                <span className={cn("vira-mix-cover relative block aspect-square overflow-hidden bg-elevated", studio ? "rounded-[8px] shadow-[0_2px_10px_rgba(0,0,0,0.12)]" : "rounded-lg")}>
                  <TrackArt cover={m.cover} className="w-full h-full" />
                  <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
                  <span className="vira-mix-text absolute left-3 right-3 bottom-3 text-white">
                    <span className="block text-[11px] font-semibold uppercase tracking-wide opacity-80">Mix</span>
                    <span className="block text-[18px] font-bold leading-tight truncate">{m.artist}</span>
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      playTracks(m.tracks, 0);
                    }}
                    aria-label={`Play ${m.name}`}
                    className="vira-card-play btn-accent absolute top-2 right-2 w-10 h-10 rounded-full flex items-center justify-center shadow-lg opacity-0 -translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 focus-visible:opacity-100 transition-all"
                  >
                    <Play size={16} fill="currentColor" className="ml-0.5" />
                  </button>
                </span>
              </div>
              <div className="mt-2.5 flex items-start gap-1">
                <div className="min-w-0 flex-1">
                  <div className="vira-card-title text-[14px] font-medium text-primary truncate">{m.name}</div>
                  <div className="vira-card-artist mt-0.5 text-[13px] text-muted line-clamp-2">
                    {others(m).length ? `With ${others(m).join(", ")}` : `${m.tracks.length} songs`}
                  </div>
                </div>
                {saveButton(m)}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** Classic's Home starts here: pick a mood and it plays. */
function MoodPicker({ wave, covers, onPick, onAuto, onMore }: { wave: WaveConfig; covers: Track[]; onPick: (style: WaveConfig["style"]) => void; onAuto: () => void; onMore: () => void }) {
  const { playTracks } = useActions();
  const [loading, setLoading] = useState<WaveConfig["style"] | null>(null);
  const latest = useRef<WaveConfig["style"] | null>(null);
  const pick = async (style: WaveConfig["style"]) => {
    latest.current = style;
    onPick(style);
    if (style === "auto") {
      setLoading(null);
      return onAuto();
    }
    setLoading(style);
    const tracks = await moodTracks(style);
    if (latest.current !== style) return; // another mood was picked meanwhile
    setLoading(null);
    if (tracks.length) playTracks(tracks, 0);
    else onAuto();
  };
  const art = covers.filter((t, i) => t.cover && covers.findIndex((o) => o.cover === t.cover) === i).slice(0, 3);
  const place = ["right-[200px] top-[44px] -rotate-6", "right-[112px] top-[20px] rotate-3", "right-[24px] top-[58px] rotate-[10deg]"];
  return (
    <section className="vira-wave relative mr-6 mt-1 rounded-2xl overflow-hidden bg-accent text-accent-ink p-7 max-md:mt-5 max-md:p-5">
      <div aria-hidden="true" className="vira-wave-shape absolute inset-y-0 right-0 w-[360px] max-[1240px]:hidden">
        {art.map((t, i) => (
          <span key={t.id} className={cn("absolute w-[150px] h-[150px] rounded-xl overflow-hidden shadow-[0_10px_30px_rgba(0,0,0,0.28)]", place[i])}>
            <TrackArt cover={t.cover} className="w-full h-full" />
          </span>
        ))}
      </div>
      <h1 className="vira-wave-title wide relative max-w-[440px] text-[36px] max-md:text-[28px] font-bold leading-[1.02] tracking-[-0.045em]">What are you in the mood for?</h1>
      <div className="relative mt-6 flex flex-wrap items-center gap-2 max-w-[520px]">
        {styleOptions.map((o) => {
          const on = wave.style === o.id;
          return (
            <button
              key={o.id}
              aria-pressed={on}
              aria-busy={loading === o.id}
              onClick={() => void pick(o.id)}
              className={cn(
                "vira-wave-mood h-10 px-4 rounded-xl text-[14px] font-semibold inline-flex items-center gap-2 transition-colors",
                on ? "bg-[color:var(--accent-ink)] text-[color:var(--accent)]" : "bg-[color:color-mix(in_srgb,var(--accent-ink)_12%,transparent)] hover:bg-[color:color-mix(in_srgb,var(--accent-ink)_20%,transparent)]",
              )}
            >
              {loading === o.id ? <Loader2 size={14} className="animate-spin" /> : on && <Play size={12} fill="currentColor" />}
              {o.id === "auto" ? "Anything" : o.id === "melancholic" ? "Sad" : o.label}
            </button>
          );
        })}
        <button onClick={onMore} aria-label="More options" title="More options" className="w-10 h-10 rounded-xl inline-flex items-center justify-center hover:bg-[color:color-mix(in_srgb,var(--accent-ink)_12%,transparent)] transition-colors">
          <SlidersHorizontal size={16} />
        </button>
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

  const recent = recentTracks.length > 0 && <CoverRow name="vira-recent" title={["Recently", "played"]} tracks={recentTracks.slice(0, ROW_SIZE)} />;

  return (
    <div className="h-full overflow-y-auto overflow-x-hidden">
      <div className="vira-home relative flex flex-col pl-6 pb-10">
        {layout === "classic" && (
          <MoodPicker
            wave={config.wave}
            covers={[...recentTracks, ...(forYou?.flatMap((s) => s.tracks) ?? []), ...(trending?.tracks ?? [])]}
            onPick={(style) => void onApplyWaveConfig({ ...config.wave, style })}
            onAuto={playWave}
            onMore={openConfigure}
          />
        )}
        {layout !== "classic" && <section className="vira-wave relative pt-7 min-h-[212px] max-md:pt-5 max-md:min-h-0">
          <WaveCanvas playing={isPlaying} className="vira-wave-shape absolute right-6 top-3 w-[38%] max-w-[420px] h-[190px] text-accent" />
          {layout === "studio" ? (
            <>
              <h1 className="vira-wave-title display relative text-[34px] text-primary leading-tight">Home</h1>
              <p className="relative mt-5 text-[12px] font-semibold uppercase tracking-wide text-muted">Your station</p>
              <h2 className="display relative mt-1 text-[22px] text-primary">{partOfDay()} drift</h2>
              <p className="relative mt-3 text-[13px] text-muted">An endless mix tuned to what you've been playing.</p>
            </>
          ) : (
            <h1 className="vira-wave-title wide relative font-bold tracking-[-0.045em] text-primary leading-[0.92]">
              <span className="block text-[50px] max-md:text-[40px]">My</span>
              <span className="block text-[78px] max-md:text-[62px] text-accent">Wave</span>
            </h1>
          )}
          <div className="relative mt-5 flex items-center gap-2">
            <button onClick={playWave} className="vira-wave-play btn btn-accent w-[132px]">
              <Play size={14} fill="currentColor" /> Play
            </button>
            <button onClick={openConfigure} aria-label="Configure My Wave" title="Configure My Wave" className="vira-wave-mood btn w-[52px] px-0">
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
        </section>}

        <div className="contents">
          {forYou === null && (
            <div className="mt-10 flex gap-6 overflow-hidden" aria-label="Loading your picks">
              {Array.from({ length: 7 }, (_, i) => (
                <div key={i} className="w-[176px] shrink-0">
                  <AlbumCardSkeleton index={i} />
                </div>
              ))}
            </div>
          )}
          {layout === "classic" && recent}
          <MixesRow userId={userId} seeds={mixSeeds} onSave={onSaveMix} />
          {forYou?.map((s) => <CoverRow key={s.key} name="vira-picks" title={s.title} tracks={s.tracks} />)}
          <SuggestedRow title={<SectionTitle title={["Suggested", "for you"]} />} seeds={mixSeeds} userId={userId} />
          {layout !== "classic" && recent}

          <section className="vira-trending relative mt-10 pr-6">
            {trending && <SectionTitle title={trending.title} />}
            <div className={cn("mt-3 -mx-2 grid grid-cols-1 md:grid-cols-2 gap-x-4", layout !== "classic" && "xl:grid-cols-3")}>
              {trending
                ? trending.tracks.map((t, i) => <TrackRow key={t.id} track={t} rank={layout === "classic" ? i + 1 : undefined} />)
                : Array.from({ length: 6 }, (_, i) => <TrackRowSkeleton key={i} index={i} />)}
            </div>
          </section>
        </div>
      </div>

      <Modal open={configureOpen} title={layout === "classic" ? "What Vira plays" : "Configure My Wave"} onClose={() => setConfigureOpen(false)}>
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
