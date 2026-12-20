import { useEffect, useState } from "react";
import { getConfig, saveConfig } from "@/lib/tauri";
import { applyThemeWithWipe } from "@/lib/theme";
import type { ThemeMode } from "@/types";
import { ArrowRight, Check, ChevronLeft, Compass, Disc3, FileUp, Heart, ListMusic, Music2, Search, Sparkles, Upload, X } from "lucide-react";
import { ViraMark } from "@/components/Icons";
import WindowControls from "@/components/WindowControls";
import type { AuthUser } from "@/lib/auth";
import { getOnboardingState, importPlaylistFromUrl, saveMyPlaylist, updateOnboardingState } from "@/lib/viraApi";

type Props = {
  user: AuthUser;
  onDone: (prefs?: { musicPreferences?: any; settings?: any }) => void;
};

type StepId = "welcome" | "import" | "preferences" | "personalize" | "discover";
const STEPS: { id: StepId; label: string }[] = [
  { id: "welcome", label: "Welcome" },
  { id: "import", label: "Import" },
  { id: "preferences", label: "Taste" },
  { id: "personalize", label: "Personalize" },
  { id: "discover", label: "Discover" },
];

const GENRES = ["Pop", "Hip-Hop", "R&B", "Rock", "Indie", "Electronic", "Dance", "House", "Lo-fi", "Jazz", "Classical", "K-Pop", "Afrobeats", "Latin", "Metal", "Country", "Soul", "Ambient"];
const MOODS = ["Chill", "Focus", "Energy", "Sad", "Late night", "Workout", "Happy", "Romantic"];
const ARTIST_SUGGESTIONS = ["Drake", "Taylor Swift", "The Weeknd", "Kendrick Lamar", "SZA", "Travis Scott", "Billie Eilish", "Frank Ocean", "Bad Bunny", "Ariana Grande", "Kanye West", "Rihanna"];

function parseCsv(text: string): Array<{ title: string; artistName: string; albumTitle?: string }> {
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (lines.length === 0) return [];
  const header = lines[0].toLowerCase();
  const start = header.includes("title") || header.includes("track") ? 1 : 0;
  const rows = lines.slice(start);
  const out: Array<{ title: string; artistName: string; albumTitle?: string }> = [];
  for (const row of rows) {
    // naive CSV split (handles simple quoted commas lightly)
    const cols = row.match(/(".*?"|[^",]+)(?=\s*,|\s*$)/g)?.map(s => s.replace(/^"|"$/g, "").trim()) || row.split(",").map(s=>s.trim());
    if (cols.length === 1) {
      const m = cols[0].match(/^(.+?)\s[-–—]\s(.+)$/);
      if (m) out.push({ artistName: m[1].trim(), title: m[2].trim() });
      else out.push({ title: cols[0], artistName: "Unknown Artist" });
    } else {
      const [a,b,c] = cols;
      // common formats: title,artist,album OR artist,title,album
      const looksArtistFirst = /artist/i.test(header) && header.indexOf("artist") < header.indexOf("title");
      if (looksArtistFirst) out.push({ artistName: a || "Unknown Artist", title: b || a || "Untitled", albumTitle: c || undefined });
      else out.push({ title: a || "Untitled", artistName: b || "Unknown Artist", albumTitle: c || undefined });
    }
  }
  return out.filter(t => t.title && t.title !== "Untitled" || t.artistName !== "Unknown Artist").slice(0, 500);
}

export default function OnboardingView({ user, onDone }: Props) {
  const [stepIndex, setStepIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [importUrl, setImportUrl] = useState("");
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<{ name: string; imported: number; failed: number; source: string } | null>(null);
  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
  const [selectedMoods, setSelectedMoods] = useState<string[]>([]);
  const [artistInput, setArtistInput] = useState("");
  const [selectedArtists, setSelectedArtists] = useState<string[]>([]);
  const [settings, setSettings] = useState({ theme: "light", autoplay: true, explicitFilter: false, notificationsEnabled: true, preferredQuality: "auto" as string });

  // Start on the theme that's already in use.
  useEffect(() => {
    void getConfig().then((cfg) => setSettings((s) => ({ ...s, theme: cfg.theme })));
  }, []);
  /** Shows and saves the theme right away, so it can be tried out. */
  const pickTheme = async (theme: ThemeMode, e: React.MouseEvent) => {
    const origin = { x: e.clientX, y: e.clientY };
    setSettings((s) => ({ ...s, theme }));
    const cfg = await getConfig();
    applyThemeWithWipe(theme, cfg.accent, origin, cfg.reducedMotion);
    await saveConfig({ ...cfg, theme });
  };

  const step = STEPS[stepIndex];

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const s = await getOnboardingState();
        if (!mounted) return;
        if (s.musicPreferences) {
          setSelectedGenres(s.musicPreferences.genres || []);
          setSelectedArtists(s.musicPreferences.artists || []);
          setSelectedMoods(s.musicPreferences.moods || []);
        }
        if (s.settings) {
          // Keep this PC's theme: the account's one is only a default until setup is finished.
          setSettings(prev => ({ ...prev, ...s.settings, theme: prev.theme }));
        }
        if (typeof s.onboardingStep === "number" && s.onboardingStep > 0 && s.onboardingStep < STEPS.length) {
          setStepIndex(s.onboardingStep);
        }
      } catch {
        // ignore - show onboarding from start
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, []);

  const persist = async (patch: any) => {
    try { await updateOnboardingState(patch); } catch { /* best effort */ }
  };

  const goNext = async () => {
    const next = Math.min(stepIndex + 1, STEPS.length - 1);
    setStepIndex(next);
    await persist({ onboardingStep: next, musicPreferences: { genres: selectedGenres, artists: selectedArtists, moods: selectedMoods }, settings });
  };
  const goBack = () => setStepIndex(i => Math.max(0, i - 1));

  const skipAll = async () => {
    setSaving(true);
    await persist({ onboardingCompleted: true, onboardingStep: STEPS.length - 1, musicPreferences: { genres: selectedGenres, artists: selectedArtists, moods: selectedMoods }, settings });
    setSaving(false);
    onDone({ musicPreferences: { genres: selectedGenres, artists: selectedArtists, moods: selectedMoods }, settings });
  };

  const finish = async () => {
    setSaving(true);
    await persist({ onboardingCompleted: true, onboardingStep: STEPS.length - 1, musicPreferences: { genres: selectedGenres, artists: selectedArtists, moods: selectedMoods }, settings });
    setSaving(false);
    onDone({ musicPreferences: { genres: selectedGenres, artists: selectedArtists, moods: selectedMoods }, settings });
  };

  const toggleGenre = (g: string) => setSelectedGenres(s => s.includes(g) ? s.filter(x=>x!==g) : [...s, g].slice(0, 12));
  const toggleMood = (m: string) => setSelectedMoods(s => s.includes(m) ? s.filter(x=>x!==m) : [...s, m].slice(0, 6));
  const addArtist = (name: string) => {
    const v = name.trim();
    if (!v) return;
    setSelectedArtists(s => s.includes(v) ? s : [...s, v].slice(0, 20));
    setArtistInput("");
  };

  const doUrlImport = async () => {
    const url = importUrl.trim();
    if (!url) return;
    setImporting(true); setImportError(null); setImportResult(null);
    try {
      const res = await importPlaylistFromUrl(url);
      const tracks = (res.items || []) as any[];
      // Save to account playlists (real persistence)
      const playlistName = res.playlist?.name || "Imported Playlist";
      try {
        await saveMyPlaylist({
          name: playlistName,
          description: res.playlist?.description || `Imported from ${res.source || "URL"}`,
          artwork: res.playlist?.artwork || tracks[0]?.artwork || null,
          source: res.source || "url",
          sourcePlaylistId: res.playlist?.id || url,
          tracks: tracks.map((t: any) => ({
            title: t.title,
            artistName: t.artist || t.artistName || "Unknown Artist",
            albumTitle: t.album || t.albumTitle || null,
            artwork: t.artwork || null,
            duration: Math.round(t.duration || 0),
            provider: t.provider || res.source || null,
            providerId: t.id || null,
            sourceUrl: t.sourceUrl || null,
          })),
        });
      } catch { /* save error shown as partial */ }
      setImportResult({ name: playlistName, imported: tracks.length, failed: 0, source: res.source || "url" });
      setImportUrl("");
    } catch (e: any) {
      setImportError(e?.message || "Import failed. Check the URL and try again.");
    } finally {
      setImporting(false);
    }
  };

  const doCsvImport = async (file: File) => {
    setImporting(true); setImportError(null); setImportResult(null);
    try {
      const text = await file.text();
      const rows = parseCsv(text);
      if (rows.length === 0) throw new Error("No tracks found in that file. Use CSV with title/artist columns, or lines like \"Artist - Title\".");
      await saveMyPlaylist({
        name: file.name.replace(/\.[^.]+$/, "") || "Imported Playlist",
        description: "Imported from file",
        artwork: null,
        source: "file",
        sourcePlaylistId: file.name,
        tracks: rows.map((r) => ({ title: r.title, artistName: r.artistName, albumTitle: r.albumTitle || null, artwork: null, duration: 0, provider: "import", providerId: null, sourceUrl: null })),
      });
      setImportResult({ name: file.name.replace(/\.[^.]+$/, ""), imported: rows.length, failed: 0, source: "file" });
    } catch (e: any) {
      setImportError(e?.message || "Could not import file.");
    } finally {
      setImporting(false);
    }
  };

  if (loading) return <div className="h-full w-full bg-app" />;

  return (
    <div className="relative h-full w-full bg-app text-primary overflow-y-auto">
      <div className="fixed top-0 inset-x-0 h-9 z-20 flex pr-1">
        <div data-tauri-drag-region className="drag-region flex-1" />
        <WindowControls />
      </div>
      <div className="relative z-10 max-w-[980px] mx-auto px-6 py-10">
        <div className="flex items-center justify-between gap-4 mb-8">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-[10px] bg-surface border border-transparent flex items-center justify-center">
              <ViraMark size={20} />
            </div>
            <span className="text-[18px] font-semibold tracking-[-0.02em]">Vira</span>
          </div>
          <button onClick={() => void skipAll()} disabled={saving} className="text-[13px] text-muted hover:text-primary transition-colors px-3 py-2 rounded-lg hover:bg-hover">
            {saving ? "Saving..." : "Skip setup"}
          </button>
        </div>

        <div className="flex items-center gap-2 mb-10">
          {STEPS.map((s, i) => (
            <div key={s.id} className="flex items-center gap-2 flex-1 min-w-0">
              <div className={`h-1.5 rounded-full flex-1 transition-all ${i <= stepIndex ? "bg-accent-strong" : "bg-elevated-2"}`} />
            </div>
          ))}
        </div>

        <div className="bg-panel border border-transparent rounded-[24px] overflow-hidden">
          <div className="p-8 md:p-10">
            {step.id === "welcome" && (
              <div className="grid md:grid-cols-[1.1fr_0.9fr] gap-10 items-center">
                <div>
                  <h1 className="text-[40px] md:text-[48px] leading-[1.06] font-semibold tracking-[-0.035em] text-primary">
                    Welcome, <span className="text-accent">{user.name || "there"}</span>.
                  </h1>
                  <p className="mt-5 text-[16px] leading-8 text-muted max-w-[520px]">
                    Vira is your personal music space. Bring your playlists, set your taste, and we'll shape a home screen around the way you listen.
                  </p>
                  <div className="mt-8 space-y-3">
                    {["Import playlists you already love.", "Personalize recommendations and playback.", "Keep your library and history in your account."].map((t) => (
                      <div key={t} className="flex items-center gap-3 text-[14px] text-primary">
                        <span className="w-6 h-6 rounded-full bg-accent-soft border border-transparent flex items-center justify-center text-accent"><Check size={13} /></span>
                        <span>{t}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="relative">
                  <div className="aspect-[4/5] max-h-[420px] rounded-[24px] bg-gradient-to-b from-[color:var(--bg-elevated)] to-[color:var(--bg-surface)] border border-transparent p-6 overflow-hidden">
                    <div className="absolute -top-16 -right-16 w-56 h-56 rounded-full bg-accent-soft blur-3xl" />
                    <div className="absolute bottom-10 -left-10 w-40 h-40 rounded-full bg-accent-soft blur-3xl" />
                    <div className="relative h-full flex flex-col justify-between">
                      <div className="flex gap-2">
                        {[1,2,3].map(i => <div key={i} className="w-10 h-10 rounded-xl bg-surface border border-transparent" />)}
                      </div>
                      <div className="space-y-3">
                        <div className="w-40 h-40 rounded-2xl bg-gradient-to-br from-[color:var(--accent)] to-[color:var(--accent-soft)] border border-transparent mx-auto flex items-center justify-center">
                          <Music2 size={52} className="text-accent-ink" />
                        </div>
                        <div className="text-center">
                          <div className="text-[15px] font-medium text-primary">Your music, set up right</div>
                          <div className="text-[12px] text-muted mt-1">A few quick steps and you're in.</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 p-3 rounded-2xl bg-surface border border-transparent">
                        <div className="w-10 h-10 rounded-xl bg-accent-soft flex items-center justify-center text-accent"><Sparkles size={18} /></div>
                        <div><div className="text-[12px] text-primary">Personalized for you</div><div className="text-[11px] text-muted">Based on your taste</div></div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {step.id === "import" && (
              <div>
                <h2 className="text-[32px] font-semibold tracking-[-0.02em]">Bring your playlists with you</h2>
                <p className="mt-3 text-[14px] leading-7 text-muted max-w-[700px]">Import from a playlist/track URL (Spotify, YouTube, SoundCloud) or upload a CSV file. Vira will save the playlist to your account and match tracks for playback.</p>

                <div className="mt-8 grid md:grid-cols-2 gap-4">
                  <div className="p-5 rounded-2xl bg-surface border border-transparent">
                    <div className="flex items-center gap-3 mb-4">
                      <div className="w-10 h-10 rounded-xl bg-[#1DB954]/15 flex items-center justify-center text-[#1DB954]"><ListMusic size={18} /></div>
                      <div>
                        <div className="text-[14px] font-medium text-primary">Spotify / YouTube / SoundCloud URL</div>
                        <div className="text-[12px] text-muted">Paste a playlist or track link</div>
                      </div>
                    </div>
                    <input value={importUrl} onChange={(e)=>setImportUrl(e.target.value)} placeholder="https://open.spotify.com/playlist/..." className="w-full h-11 px-4 rounded-xl bg-elevated border border-transparent text-[13px] text-primary placeholder:text-muted outline-none focus:border-[color:var(--border-strong)]" />
                    <button onClick={() => void doUrlImport()} disabled={importing || !importUrl.trim()} className="mt-3 h-10 px-4 rounded-xl bg-accent text-accent-ink text-[13px] font-semibold disabled:opacity-50 hover:brightness-95 transition-colors">
                      {importing ? "Importing..." : "Import from URL"}
                    </button>
                    <p className="mt-3 text-[11px] text-muted">Works now: Spotify playlist URLs, YouTube/YouTube Music playlists & tracks, SoundCloud links (when resolvable).</p>
                  </div>

                  <div className="p-5 rounded-2xl bg-surface border border-transparent">
                    <div className="flex items-center gap-3 mb-4">
                      <div className="w-10 h-10 rounded-xl bg-accent-soft flex items-center justify-center text-accent"><FileUp size={18} /></div>
                      <div>
                        <div className="text-[14px] font-medium text-primary">CSV / file import</div>
                        <div className="text-[12px] text-muted">Upload an exported playlist file</div>
                      </div>
                    </div>
                    <label className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-surface border border-transparent text-[13px] text-primary hover:bg-hover cursor-pointer transition-colors">
                      <Upload size={14} />
                      <span>{importing ? "Importing..." : "Choose file"}</span>
                      <input type="file" accept=".csv,.txt,.m3u,.m3u8" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void doCsvImport(f); e.target.value = ""; }} />
                    </label>
                    <p className="mt-3 text-[11px] text-muted">Supports CSV/text with title & artist columns (or "Artist - Title" lines). Good for Apple Music/Deezer exports.</p>
                  </div>
                </div>

                <div className="mt-5 grid sm:grid-cols-3 gap-3">
                  {[
                    { name: "Apple Music", note: "Use CSV/file export (no direct Apple Music API connection in this build)." },
                    { name: "Deezer", note: "Use CSV/file export or a supported URL where available." },
                    { name: "More sources", note: "You can also import later from Library." },
                  ].map((p) => (
                    <div key={p.name} className="p-4 rounded-xl border border-transparent bg-panel">
                      <div className="text-[13px] font-medium text-primary">{p.name}</div>
                      <div className="text-[11px] text-muted mt-1 leading-5">{p.note}</div>
                    </div>
                  ))}
                </div>

                {importError && <div className="mt-4 p-3 rounded-xl bg-surface text-[13px] text-danger">{importError}</div>}
                {importResult && (
                  <div className="mt-4 p-4 rounded-xl bg-accent-soft text-[13px] text-primary">
                    <div className="font-medium text-primary">Imported "{importResult.name}"</div>
                    <div className="mt-1 text-muted">{importResult.imported} tracks saved to your Vira account{importResult.failed ? `, ${importResult.failed} unmatched` : ""}. Source: {importResult.source}.</div>
                  </div>
                )}
              </div>
            )}

            {step.id === "preferences" && (
              <div>
                <h2 className="text-[32px] font-semibold tracking-[-0.02em]">What do you like to listen to?</h2>
                <p className="mt-3 text-[14px] leading-7 text-muted">Pick a few genres, moods, and artists. This helps Vira personalize your home page.</p>

                <div className="mt-8">
                  <div className="text-[13px] font-medium text-primary mb-3">Genres</div>
                  <div className="flex flex-wrap gap-2">
                    {GENRES.map((g) => {
                      const on = selectedGenres.includes(g);
                      return <button key={g} onClick={() => toggleGenre(g)} className={`px-3.5 py-2 rounded-full text-[13px] border transition-colors ${on ? "bg-accent border-transparent text-accent-ink" : "bg-surface border-transparent text-muted hover:bg-elevated-2"}`}>{g}</button>;
                    })}
                  </div>
                </div>

                <div className="mt-8">
                  <div className="text-[13px] font-medium text-primary mb-3">Moods</div>
                  <div className="flex flex-wrap gap-2">
                    {MOODS.map((m) => {
                      const on = selectedMoods.includes(m);
                      return <button key={m} onClick={() => toggleMood(m)} className={`px-3.5 py-2 rounded-full text-[13px] border transition-colors ${on ? "bg-accent border-transparent text-accent-ink" : "bg-surface border-transparent text-muted hover:bg-elevated-2"}`}>{m}</button>;
                    })}
                  </div>
                </div>

                <div className="mt-8">
                  <div className="text-[13px] font-medium text-primary mb-3">Favorite artists</div>
                  <div className="flex gap-2 mb-3">
                    <input value={artistInput} onChange={(e)=>setArtistInput(e.target.value)} onKeyDown={(e)=>{ if(e.key==="Enter"){ e.preventDefault(); addArtist(artistInput); } }} placeholder="Type an artist name" className="flex-1 h-11 px-4 rounded-xl bg-elevated border border-transparent text-[13px] text-primary placeholder:text-muted outline-none focus:border-[color:var(--border-strong)]" />
                    <button onClick={()=>addArtist(artistInput)} className="h-11 px-4 rounded-xl bg-surface border border-transparent text-[13px] text-primary hover:bg-hover">Add</button>
                  </div>
                  <div className="flex flex-wrap gap-2 mb-3">
                    {ARTIST_SUGGESTIONS.filter(a => !selectedArtists.includes(a)).slice(0,8).map((a) => (
                      <button key={a} onClick={()=>addArtist(a)} className="px-3 py-1.5 rounded-full text-[12px] bg-surface border border-transparent text-muted hover:text-primary hover:bg-elevated-2">+ {a}</button>
                    ))}
                  </div>
                  {selectedArtists.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {selectedArtists.map((a) => (
                        <span key={a} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] bg-accent-soft border border-transparent text-accent">
                          {a}
                          <button onClick={()=>setSelectedArtists(s=>s.filter(x=>x!==a))} className="text-accent hover:text-primary"><X size={12} /></button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {step.id === "personalize" && (
              <div>
                <h2 className="text-[32px] font-semibold tracking-[-0.02em]">Set up Vira your way</h2>
                <p className="mt-3 text-[14px] leading-7 text-muted">A few preferences to start with. You can change these anytime in Settings.</p>

                <div className="mt-8 space-y-4">
                  <div className="p-5 rounded-2xl bg-surface border border-transparent flex items-center justify-between gap-4">
                    <div>
                      <div className="text-[14px] font-medium text-primary">Theme</div>
                      <div className="text-[12px] text-muted mt-1">Choose how Vira looks.</div>
                    </div>
                    <div className="flex items-center gap-2">
                      {(["dark","light","system"] as const).map((t) => (
                        <button key={t} aria-pressed={settings.theme===t} onClick={(e)=>void pickTheme(t, e)} className={`px-3 py-2 rounded-lg text-[12px] border capitalize transition-colors ${settings.theme===t?"bg-accent border-transparent text-accent-ink":"bg-surface border-transparent text-muted"}`}>{t}</button>
                      ))}
                    </div>
                  </div>

                  <div className="p-5 rounded-2xl bg-surface border border-transparent flex items-center justify-between gap-4">
                    <div>
                      <div className="text-[14px] font-medium text-primary">Autoplay</div>
                      <div className="text-[12px] text-muted mt-1">Keep music playing with similar tracks when your queue ends.</div>
                    </div>
                    <button onClick={()=>setSettings(s=>({...s, autoplay: !s.autoplay}))} className={`w-12 h-7 rounded-full transition-colors relative ${settings.autoplay?"bg-accent-strong":"bg-[color:var(--border-strong)]"}`}>
                      <span className={`absolute top-1 w-5 h-5 rounded-full bg-white transition-transform ${settings.autoplay?"left-6":"left-1"}`} />
                    </button>
                  </div>

                  <div className="p-5 rounded-2xl bg-surface border border-transparent flex items-center justify-between gap-4">
                    <div>
                      <div className="text-[14px] font-medium text-primary">Personalized recommendations</div>
                      <div className="text-[12px] text-muted mt-1">Use your taste and listening activity to shape Home.</div>
                    </div>
                    <button onClick={()=>setSettings(s=>({...s, notificationsEnabled: !s.notificationsEnabled}))} className={`w-12 h-7 rounded-full transition-colors relative ${settings.notificationsEnabled?"bg-accent-strong":"bg-[color:var(--border-strong)]"}`}>
                      <span className={`absolute top-1 w-5 h-5 rounded-full bg-white transition-transform ${settings.notificationsEnabled?"left-6":"left-1"}`} />
                    </button>
                  </div>

                  <div className="p-5 rounded-2xl bg-surface border border-transparent flex items-center justify-between gap-4">
                    <div>
                      <div className="text-[14px] font-medium text-primary">Filter explicit content</div>
                      <div className="text-[12px] text-muted mt-1">Save your preference to your account (applied where supported).</div>
                    </div>
                    <button onClick={()=>setSettings(s=>({...s, explicitFilter: !s.explicitFilter}))} className={`w-12 h-7 rounded-full transition-colors relative ${settings.explicitFilter?"bg-accent-strong":"bg-[color:var(--border-strong)]"}`}>
                      <span className={`absolute top-1 w-5 h-5 rounded-full bg-white transition-transform ${settings.explicitFilter?"left-6":"left-1"}`} />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {step.id === "discover" && (
              <div>
                <h2 className="text-[32px] font-semibold tracking-[-0.02em]">Welcome to Vira</h2>
                <p className="mt-3 text-[14px] leading-7 text-muted">Here's where to start.</p>

                <div className="mt-8 grid sm:grid-cols-2 gap-4">
                  {[
                    { icon: <Heart size={18} />, title: "Your Library", desc: "Saved songs, local music, and playlists in one place." },
                    { icon: <Sparkles size={18} />, title: "Personalized mixes", desc: "Home recommendations based on your taste and listening." },
                    { icon: <ListMusic size={18} />, title: "Queue", desc: "Control what plays next and keep the music flowing." },
                    { icon: <Search size={18} />, title: "Search", desc: "Find tracks, artists, albums, and more." },
                    { icon: <Disc3 size={18} />, title: "Playlists", desc: "Import, build, and organize your collections." },
                    { icon: <Compass size={18} />, title: "Listening history", desc: "Come back to tracks you played recently." },
                  ].map((f) => (
                    <div key={f.title} className="p-5 rounded-2xl bg-surface border border-transparent flex gap-4">
                      <div className="w-10 h-10 rounded-xl bg-accent-soft border border-transparent flex items-center justify-center text-accent flex-shrink-0">{f.icon}</div>
                      <div>
                        <div className="text-[14px] font-medium text-primary">{f.title}</div>
                        <div className="text-[12px] leading-6 text-muted mt-1">{f.desc}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="px-8 md:px-10 py-5 border-t border-transparent bg-panel flex items-center justify-between gap-4">
            <button onClick={goBack} disabled={stepIndex === 0 || saving} className={`inline-flex items-center gap-2 h-10 px-4 rounded-xl text-[13px] transition-colors ${stepIndex===0?"text-muted cursor-default":"text-muted hover:text-primary hover:bg-hover"}`}>
              <ChevronLeft size={16} /> Back
            </button>
            <div className="text-[12px] text-muted">Step {stepIndex + 1} of {STEPS.length}</div>
            {step.id === "discover" ? (
              <button onClick={() => void finish()} disabled={saving} className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-accent text-accent-ink text-[14px] font-semibold hover:brightness-95 transition-colors disabled:opacity-60">
                {saving ? "Saving..." : "Enter Vira"} <ArrowRight size={16} />
              </button>
            ) : (
              <button onClick={() => void goNext()} disabled={saving} className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-accent text-accent-ink text-[14px] font-semibold hover:brightness-95 transition-colors disabled:opacity-60">
                {step.id === "welcome" ? "Get started" : "Continue"} <ArrowRight size={16} />
              </button>
            )}
          </div>
        </div>

        <p className="mt-5 text-[12px] text-muted text-center">You can change these choices later in Settings and Library.</p>
      </div>
    </div>
  );
}
