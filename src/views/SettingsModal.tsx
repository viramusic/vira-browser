import { Database, Info, Keyboard, LayoutGrid, LogOut, MessageCircle, Play, RotateCcw, Search, SwatchBook, User, X, RefreshCw } from "lucide-react";
import { checkForUpdates, installUpdate, useUpdates, type UpdateState } from "@/lib/updates";
import { useState } from "react";
import pkg from "../../package.json";
import { Backdrop } from "@/components/Modal";
import PasswordForm from "@/components/PasswordForm";
import Toggle, { Segmented } from "@/components/Toggle";
import { ViraMark } from "@/components/Icons";
import type { AccentId, AppConfig } from "@/types";
import { refreshUser, type AuthUser } from "@/lib/auth";
import type { Profile } from "@/lib/profile";
import { cn, isTauri } from "@/lib/utils";
import { setCustomLayout, TEMPLATES, useCustomLayout } from "@/lib/customLayout";
import { openLink } from "@/lib/openLink";
import { useIsPhone } from "@/components/MobileShell";
import { comboOf, defaultShortcuts, getShortcuts, setShortcuts, SHORTCUTS, type ShortcutId } from "@/lib/shortcuts";

interface Props {
  config: AppConfig;
  authUser: AuthUser | null;
  /** The section to open first. */
  startAt?: SectionId;
  onUser: (user: AuthUser) => void;
  profile: Profile;
  playCount: number;
  onClearHistory: () => Promise<void>;
  onLogout: () => Promise<void>;
  onUpdateConfig: (patch: Partial<AppConfig>, origin?: { x: number; y: number } | null) => void;
  onNotice: (message: string) => void;
  /** Close settings and open the custom layout editor. */
  onEditLayout: () => void;
  onClose: () => void;
}

type SectionId = "account" | "playback" | "shortcuts" | "appearance" | "overlay" | "discord" | "storage" | "about";

// `find` holds extra words the settings search should match.
const GROUPS: Array<{ label: string; items: Array<{ id: SectionId; label: string; hint: string; icon: typeof User; find: string }> }> = [
  { label: "Account", items: [{ id: "account", label: "Account", hint: "Your name and sign-in.", icon: User, find: "display name email password sign out logout" }] },
  {
    label: "Player",
    items: [
      { id: "playback", label: "Playback", hint: "How songs play and what comes next.", icon: Play, find: "autoplay similar smart queue double click crossfade fade" },
      { id: "shortcuts", label: "Shortcuts", hint: "Click a shortcut, then press the new keys.", icon: Keyboard, find: "keyboard keys hotkeys volume step held" },
    ],
  },
  {
    label: "Interface",
    items: [
      { id: "appearance", label: "Appearance", hint: "Choose how the app looks.", icon: SwatchBook, find: "layout classic float studio custom css theme dark light system accent color motion sidebar pinned playlists christmas holiday snow" },
      { id: "overlay", label: "Overlay", hint: "A small player that floats above your other apps.", icon: LayoutGrid, find: "mini player always on top opacity" },
    ],
  },
  { label: "Integrations", items: [{ id: "discord", label: "Discord", hint: "Show your music on Discord.", icon: MessageCircle, find: "rich presence rpc" }] },
  {
    label: "Application",
    items: [
      { id: "storage", label: "Storage", hint: "What Vira remembers about your listening.", icon: Database, find: "history recent searches clear cache" },
      { id: "about", label: "About", hint: "Your personal music player.", icon: Info, find: "version update" },
    ],
  },
];
const SECTIONS = GROUPS.flatMap((g) => g.items);

const ACCENTS: Array<{ id: AccentId; label: string; color: string }> = [
  { id: "amber", label: "Amber", color: "#f2a93b" },
  { id: "ice", label: "Ice", color: "#b5d6ff" },
  { id: "olive", label: "Olive", color: "#bdbb1a" },
  { id: "green", label: "Green", color: "#6ccf00" },
  { id: "lime", label: "Lime", color: "#c3e8a5" },
  { id: "blue", label: "Blue", color: "#3f72ec" },
  { id: "orchid", label: "Orchid", color: "#ab4fb3" },
  { id: "teal", label: "Teal", color: "#12cfa0" },
  { id: "red", label: "Red", color: "#dc2a31" },
  { id: "violet", label: "Violet", color: "#735bec" },
];

const UPDATE_TEXT: Partial<Record<UpdateState["status"], string>> = {
  latest: "You have the latest version.",
  checkFailed: "Couldn't check. Try again in a moment.",
  downloading: "Downloading the update…",
  restarting: "Restarting Vira…",
  failed: "The update didn't work. Try again.",
};

function UpdateCheck() {
  const { status, update } = useUpdates();
  const busy = status === "checking" || status === "downloading" || status === "restarting";
  return (
    <div className="relative mt-auto flex items-end justify-between gap-4">
      <div className="text-[13px] text-muted">
        <div>Version {pkg.version}</div>
        <div role="status" className="mt-0.5 min-h-[20px]">{status === "available" ? `Vira ${update?.version} is ready.` : UPDATE_TEXT[status]}</div>
      </div>
      {isTauri() && (
        <button disabled={busy} onClick={() => void (update ? installUpdate() : checkForUpdates(true))} className="btn shrink-0">
          <RefreshCw size={14} className={status === "checking" ? "animate-spin" : undefined} />
          {update ? "Update and restart" : status === "checking" ? "Checking…" : "Check for updates"}
        </button>
      )}
    </div>
  );
}

const centerOf = (e: React.MouseEvent) => {
  const r = e.currentTarget.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

function Card({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <section className="mb-7">
      {title && <h3 className="text-[14px] font-semibold mb-2.5 ml-0.5">{title}</h3>}
      <div className="vira-settings-card rounded-xl bg-surface px-4 py-1.5">{children}</div>
    </section>
  );
}

function Row({ label, hint, children }: { label: string; hint: string; children: React.ReactNode }) {
  return (
    <div className="vira-settings-row flex items-center justify-between gap-6 min-h-[58px] py-2 max-md:flex-col max-md:items-stretch max-md:gap-2.5">
      <div className="min-w-0">
        <div className="text-[14px] font-medium text-primary">{label}</div>
        <div className="text-[12px] text-muted mt-0.5">{hint}</div>
      </div>
      <div className="shrink-0 max-md:self-start max-md:max-w-full max-md:overflow-x-auto">{children}</div>
    </div>
  );
}

function Shortcuts({ config, onUpdateConfig }: Pick<Props, "config" | "onUpdateConfig">) {
  const [map, setMap] = useState(getShortcuts);
  const [editing, setEditing] = useState<ShortcutId | null>(null);
  const save = (next: typeof map) => {
    setShortcuts(next);
    setMap(next);
  };
  const capture = (id: ShortcutId, e: React.KeyboardEvent) => {
    if (editing !== id) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === "Escape") return setEditing(null);
    const combo = comboOf(e);
    if (!combo) return;
    // One combination does one thing: take it away from any other shortcut.
    const next = { ...map };
    for (const s of SHORTCUTS) if (next[s.id] === combo) next[s.id] = "";
    next[id] = combo;
    save(next);
    setEditing(null);
  };
  return (
    <>
      <div className="flex justify-end mb-3 -mt-1">
        <button onClick={() => save(defaultShortcuts())} className="btn">
          <RotateCcw size={14} /> Reset defaults
        </button>
      </div>
      <div className="flex flex-wrap gap-2 mb-7">
        {SHORTCUTS.map((s) => (
          <button
            key={s.id}
            onClick={() => setEditing(editing === s.id ? null : s.id)}
            onKeyDown={(e) => capture(s.id, e)}
            onBlur={() => setEditing(null)}
            className={cn("h-12 pl-4 pr-2 rounded-xl flex items-center gap-4 transition-colors", editing === s.id ? "bg-accent-soft" : "bg-surface hover:bg-elevated")}
          >
            <span className="text-[14px] font-medium">{s.label}</span>
            <span className="flex gap-1">
              {editing === s.id ? (
                <span className="h-8 px-2.5 flex items-center text-[13px] text-accent">Press keys…</span>
              ) : (
                (map[s.id] || "Not set").split(" + ").map((k) => (
                  <kbd key={k} className="h-8 min-w-8 px-2.5 rounded-lg bg-elevated-2 flex items-center justify-center font-sans text-[13px] font-medium">
                    {k}
                  </kbd>
                ))
              )}
            </span>
          </button>
        ))}
      </div>
      <Card title="Volume keys">
        <Row label="When the key is held" hint="Keep changing the volume, or change it once per press.">
          <Segmented
            label="When the key is held"
            value={config.volumeHold ? "hold" : "once"}
            options={[
              { id: "hold", label: "Keep changing" },
              { id: "once", label: "Once per press" },
            ]}
            onChange={(v) => onUpdateConfig({ volumeHold: v === "hold" })}
          />
        </Row>
        <Row label="Volume step" hint="How much one press changes the volume.">
          <Segmented
            label="Volume step"
            value={Math.round(config.volumeStep * 100)}
            options={[1, 2, 5, 10].map((n) => ({ id: n, label: `${n}%` }))}
            onChange={(n) => onUpdateConfig({ volumeStep: n / 100 })}
          />
        </Row>
      </Card>
    </>
  );
}

function OverlaySettings({ config, onUpdateConfig }: Pick<Props, "config" | "onUpdateConfig">) {
  const { overlays } = config;
  return (
    <Card>
      <Row label="Mini player" hint="Keeps the song and its controls on top of your other apps. Drag it anywhere.">
        <Toggle checked={overlays.miniPlayer} onChange={(miniPlayer) => onUpdateConfig({ overlays: { ...overlays, miniPlayer } })} label="Mini player" />
      </Row>
      <Row label="Opacity" hint="How solid the mini player looks.">
        <div className="flex items-center gap-3 w-52">
          <input
            type="range"
            min={0.3}
            max={1}
            step={0.01}
            value={overlays.opacity}
            onChange={(e) => onUpdateConfig({ overlays: { ...overlays, opacity: Number(e.target.value) } })}
            className="w-full always-thumb"
            style={{ ["--range-pct" as string]: `${((overlays.opacity - 0.3) / 0.7) * 100}%` }}
            aria-label="Mini player opacity"
          />
          <span className="text-[12px] text-muted tabular-nums w-10 text-right">{Math.round(overlays.opacity * 100)}%</span>
        </div>
      </Row>
    </Card>
  );
}

export default function SettingsModal(props: Props) {
  const { config, authUser, onUser, profile, playCount, onClearHistory, onLogout, onUpdateConfig, onNotice, onClose } = props;
  const [section, setSection] = useState<SectionId>(props.startAt ?? "appearance");
  const [query, setQuery] = useState("");
  const [name, setName] = useState(profile.displayName);
  const hasPassword = authUser?.hasPassword !== false;
  const [editPassword, setEditPassword] = useState(props.startAt === "account" && !hasPassword);
  const needle = query.trim().toLowerCase();
  const groups = GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => `${i.label} ${i.find}`.toLowerCase().includes(needle)) })).filter((g) => g.items.length);
  const current = SECTIONS.find((s) => s.id === section)!;
  const { sidebar, wave } = config;
  const custom = useCustomLayout();
  const isPhone = useIsPhone();

  const clearHistory = async () => {
    try {
      await onClearHistory();
      onNotice("Listening history cleared");
    } catch {
      onNotice("Cleared on this device, but the server copy is still there.");
    }
  };

  return (
    <Backdrop onClose={onClose} label="Settings" className="items-center justify-center p-6 max-md:p-0">
      <div className="vira-settings relative w-full max-w-[940px] h-full max-h-[700px] rounded-[20px] bg-app p-2 flex shadow-dialog animate-scale-in max-md:max-h-none max-md:rounded-none max-md:flex-col max-md:p-0">
        <div className="vira-settings-menu w-[230px] shrink-0 flex flex-col pr-2 min-h-0 max-md:w-full max-md:pr-0 max-md:pt-2 max-md:border-b max-md:border-[color:var(--border-subtle)]">
          <div className="relative shrink-0 max-md:hidden">
            <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search settings…" aria-label="Search settings" className="field pl-9 bg-elevated-2" />
          </div>
          <nav aria-label="Settings" className="flex-1 min-h-0 overflow-y-auto no-scrollbar py-2 max-md:flex max-md:overflow-x-auto max-md:overflow-y-hidden max-md:px-2 max-md:gap-1">
            {groups.map((g) => (
              <div key={g.label} className="mb-2 max-md:mb-0 max-md:flex max-md:gap-1">
                <div className="px-2.5 pt-2 pb-1.5 text-[12px] font-medium text-muted max-md:hidden">{g.label}</div>
                {g.items.map((i) => (
                  <button
                    key={i.id}
                    aria-current={section === i.id ? "page" : undefined}
                    onClick={() => setSection(i.id)}
                    className={cn(
                      "w-full h-8 mb-px px-2.5 rounded-lg flex items-center gap-2.5 text-[13px] font-medium transition-colors max-md:w-auto max-md:shrink-0 max-md:whitespace-nowrap",
                      section === i.id ? "bg-elevated-2 text-primary" : "text-primary/75 hover:bg-hover",
                    )}
                  >
                    <i.icon size={15} /> {i.label}
                  </button>
                ))}
              </div>
            ))}
            {groups.length === 0 && <p className="p-2.5 text-[13px] text-muted">No settings match “{query.trim()}”.</p>}
          </nav>
          <div className="shrink-0 flex items-center gap-2.5 p-2 rounded-xl bg-elevated-2 max-md:hidden">
            <span className="w-8 h-8 rounded-lg bg-app flex items-center justify-center text-[13px] font-medium">{profile.initial}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-medium truncate">{profile.displayName}</span>
              <span className="block text-[12px] text-muted truncate">@{profile.handle}</span>
            </span>
            <button onClick={() => void onLogout()} className="icon-btn" aria-label="Sign out" title="Sign out">
              <LogOut size={15} />
            </button>
          </div>
        </div>

        <div className="flex-1 min-w-0 min-h-0 rounded-[14px] bg-modal overflow-y-auto p-5 max-md:rounded-none max-md:p-4">
          <div className="flex items-start justify-between mb-5">
            <div>
              <h2 className="text-[18px] font-semibold">{current.label}</h2>
              <p className="text-[13px] text-muted mt-0.5">{current.hint}</p>
            </div>
            <button onClick={onClose} aria-label="Close settings" className="icon-btn">
              <X size={17} />
            </button>
          </div>

          {section === "account" && (
            <Card>
              <Row label="Display name" hint="Shown on your profile and playlists.">
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    profile.update({ displayName: name.trim() });
                    onNotice("Display name saved");
                  }}
                >
                  <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} aria-label="Display name" className="field h-8 w-44" />
                  <button type="submit" disabled={!name.trim() || name.trim() === profile.displayName} className="btn btn-accent">
                    Save
                  </button>
                </form>
              </Row>
              <Row label="Email" hint={authUser?.email || "Not signed in"}>
                <button onClick={() => void onLogout()} className="btn">
                  Sign out
                </button>
              </Row>
              {authUser && (
                <>
                  <Row label="Password" hint={hasPassword ? "Used to sign in with your email." : `Required. You've only signed in with ${authUser.provider === "discord" ? "Discord" : "Google"} so far.`}>
                    {!editPassword && (
                      <button onClick={() => setEditPassword(true)} className={cn("btn", !hasPassword && "btn-accent")}>
                        {hasPassword ? "Change password" : "Set password"}
                      </button>
                    )}
                  </Row>
                  {editPassword && (
                    <PasswordForm
                      email={authUser.email}
                      hasPassword={hasPassword}
                      onCancel={() => setEditPassword(false)}
                      onSaved={() => {
                        setEditPassword(false);
                        onNotice(hasPassword ? "Password changed" : "Password set");
                        onUser({ ...authUser, hasPassword: true });
                        void refreshUser().catch(() => {});
                      }}
                    />
                  )}
                </>
              )}
            </Card>
          )}

          {section === "playback" && (
            <Card>
              <Row label="Autoplay" hint="Keep playing similar music when your queue ends.">
                <Toggle checked={wave.autoplaySimilar} onChange={(v) => onUpdateConfig({ wave: { ...wave, autoplaySimilar: v } })} label="Autoplay" />
              </Row>
              <Row label="Smart Queue" hint="Add similar songs when the queue runs low.">
                <Toggle checked={wave.smartQueue} onChange={(v) => onUpdateConfig({ wave: { ...wave, smartQueue: v } })} label="Smart Queue" />
              </Row>
              <Row label="Double-click a song" hint="What happens in playlists and collections.">
                <Segmented
                  label="Double-click a song"
                  value={config.doubleClickAction}
                  options={[
                    { id: "play", label: "Play now" },
                    { id: "next", label: "Play next" },
                    { id: "queue", label: "Add to queue" },
                  ]}
                  onChange={(doubleClickAction) => onUpdateConfig({ doubleClickAction })}
                />
              </Row>
              <Row label="Audio quality" hint="Prefer higher-quality streams when the source supports it. Local lossless files stay lossless.">
                <Segmented
                  label="Audio quality"
                  value={config.audioQuality}
                  options={[
                    { id: "auto", label: "Auto" },
                    { id: "high", label: "High" },
                    { id: "lossless", label: "Lossless" },
                  ]}
                  onChange={(audioQuality) => onUpdateConfig({ audioQuality })}
                />
              </Row>
              <Row label="Crossfade" hint="Blend the end of each song into the next.">
                <Segmented
                  label="Crossfade"
                  value={String(config.crossfade || 0)}
                  options={[
                    { id: "0", label: "Off" },
                    { id: "3", label: "3s" },
                    { id: "6", label: "6s" },
                    { id: "9", label: "9s" },
                    { id: "12", label: "12s" },
                  ]}
                  onChange={(v) => onUpdateConfig({ crossfade: Number(v) })}
                />
              </Row>
            </Card>
          )}

          {section === "shortcuts" && <Shortcuts config={config} onUpdateConfig={onUpdateConfig} />}

          {section === "appearance" && (
            <>
              <Card>
                <Row label="Layout" hint="How the app is arranged. Pick Custom to build your own.">
                  <Segmented
                    label="Layout"
                    value={custom.on && !isPhone ? "custom" : config.layout}
                    options={[
                      { id: "classic", label: "Classic" },
                      { id: "float", label: "Float" },
                      { id: "studio", label: "Studio" },
                      ...(isPhone ? [] : [{ id: "custom" as const, label: "Custom" }]),
                    ]}
                    onChange={(layout, e) => {
                      if (layout === "custom") {
                        setCustomLayout({ on: true, ...(custom.css.trim() ? {} : { css: TEMPLATES[0].css }) });
                        return;
                      }
                      setCustomLayout({ on: false });
                      // Studio is made for red; the others keep what you picked.
                      const accent = layout === "studio" ? "red" : config.accent === "red" && config.layout === "studio" ? "ice" : config.accent;
                      onUpdateConfig({ layout, accent }, centerOf(e));
                    }}
                  />
                </Row>
                {custom.on && !isPhone && (
                  <Row label="Your layout" hint="Move, resize and recolor the app with CSS.">
                    <button onClick={props.onEditLayout} className="btn">Edit layout</button>
                  </Row>
                )}
                <Row label="Christmas theme" hint="Snow and fairy lights over any theme, until January 6.">
                  <Toggle checked={config.holiday ?? true} onChange={(holiday) => onUpdateConfig({ holiday })} label="Christmas theme" />
                </Row>
                <Row label="Theme" hint="Follow your system, or pick one.">
                  <Segmented
                    label="Theme"
                    value={config.theme}
                    options={[
                      { id: "system", label: "System" },
                      { id: "light", label: "Light" },
                      { id: "dark", label: "Dark" },
                    ]}
                    onChange={(theme, e) => onUpdateConfig({ theme }, centerOf(e))}
                  />
                </Row>
                <Row label="Accent color" hint="Buttons, sliders and highlights.">
                  <div role="group" aria-label="Accent color" className="flex gap-2.5">
                    {ACCENTS.map((a) => (
                      <button
                        key={a.id}
                        aria-label={a.label}
                        title={a.label}
                        aria-pressed={config.accent === a.id}
                        onClick={(e) => onUpdateConfig({ accent: a.id }, centerOf(e))}
                        className="w-[22px] h-[22px] rounded-full transition-transform hover:scale-110"
                        style={{ background: a.color, boxShadow: config.accent === a.id ? `0 0 0 2px var(--bg-surface), 0 0 0 4px ${a.color}` : undefined }}
                      />
                    ))}
                  </div>
                </Row>
                <Row label="Reduced motion" hint="Keep the wave and other animations still.">
                  <Toggle checked={config.reducedMotion} onChange={(v) => onUpdateConfig({ reducedMotion: v })} label="Reduced motion" />
                </Row>
              </Card>
              <Card title="Playlists">
                <Row label="Recently played" hint="Show it with your playlists.">
                  <Toggle checked={sidebar.showRecent} onChange={(v) => onUpdateConfig({ sidebar: { ...sidebar, showRecent: v } })} label="Show recently played" />
                </Row>
                <Row label="On this device" hint="Show the shortcut to your music files.">
                  <Toggle checked={sidebar.showLocal} onChange={(v) => onUpdateConfig({ sidebar: { ...sidebar, showLocal: v } })} label="Show on this device" />
                </Row>
                <Row label="Only pinned playlists" hint="Hide playlists you haven't pinned. Liked songs always stay.">
                  <Toggle checked={sidebar.pinnedOnly} onChange={(v) => onUpdateConfig({ sidebar: { ...sidebar, pinnedOnly: v } })} label="Only pinned playlists" />
                </Row>
              </Card>
            </>
          )}

          {section === "overlay" && <OverlaySettings {...props} />}

          {section === "discord" && (
            <Card>
              <Row label="Rich Presence" hint="Show the song you're playing on your Discord profile.">
                <Toggle checked={config.discordRpc} onChange={(v) => onUpdateConfig({ discordRpc: v })} label="Discord Rich Presence" />
              </Row>
            </Card>
          )}

          {section === "storage" && (
            <Card>
              <Row label="Listening history" hint={`${playCount} recent ${playCount === 1 ? "song" : "songs"}. Clearing also resets your top tracks and artists.`}>
                <button disabled={playCount === 0} onClick={() => void clearHistory()} className="btn btn-danger">
                  Clear history
                </button>
              </Row>
              <Row label="Recent searches" hint={`${config.recentSearches.length} saved.`}>
                <button disabled={config.recentSearches.length === 0} onClick={() => onUpdateConfig({ recentSearches: [] })} className="btn btn-danger">
                  Clear searches
                </button>
              </Row>
            </Card>
          )}

          {section === "about" && (
            <div className="relative overflow-hidden rounded-2xl bg-surface p-7 h-[300px] flex flex-col">
              <ViraMark size={620} className="absolute -right-24 -top-24 opacity-[0.04]" />
              <ViraMark size={46} />
              <div className="wide mt-3 text-[22px] font-bold tracking-[-0.03em]">Vira</div>
              <UpdateCheck />
              <div className="mt-auto text-[12px] text-muted">
                Lyrics by{" "}
                <a href="https://lrc.red" target="_blank" rel="noreferrer" onClick={openLink} className="underline underline-offset-2 hover:text-primary">lrc.red</a>
                {" "}and{" "}
                <a href="https://lrclib.net" target="_blank" rel="noreferrer" onClick={openLink} className="underline underline-offset-2 hover:text-primary">LRCLIB</a>
              </div>
            </div>
          )}
        </div>
      </div>
    </Backdrop>
  );
}
