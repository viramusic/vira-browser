import { useRef } from "react";
import { RotateCcw } from "lucide-react";
import Toggle from "@/components/Toggle";
import { BANDS, headroom, MAX_DB, PRESETS, setEqualizer, useEqualizer } from "@/lib/equalizer";
import { cn } from "@/lib/utils";

const W = 600;
const H = 220;
const x = (i: number) => ((i + 0.5) / BANDS.length) * W;
const y = (db: number) => H / 2 - (db / (MAX_DB + 3)) * (H / 2);
const signed = (db: number) => (db > 0 ? "+" : "") + db;

/** A smooth line through every dot. */
function line(bands: number[]) {
  const dots = [[0, y(bands[0])], ...bands.map((db, i) => [x(i), y(db)]), [W, y(bands[bands.length - 1])]];
  return dots.slice(1).reduce((path, [px, py], i) => {
    const [lx, ly] = dots[i];
    const mid = (lx + px) / 2;
    return `${path} C${mid},${ly} ${mid},${py} ${px},${py}`;
  }, `M0,${dots[0][1]}`);
}

/** Settings page for the equalizer: a curve with a handle for each band. */
export default function EqualizerSettings() {
  const { on, bands } = useEqualizer();
  const graph = useRef<HTMLDivElement>(null);
  const preset = PRESETS.find((p) => p.bands.every((b, i) => b === bands[i]));
  const curve = line(bands);
  const set = (i: number, db: number) => setEqualizer({ on: true, bands: bands.map((b, j) => (j === i ? Math.max(-MAX_DB, Math.min(MAX_DB, db)) : b)) });
  const drag = (i: number, e: React.PointerEvent) => {
    const box = graph.current?.getBoundingClientRect();
    if (box) set(i, Math.round((0.5 - (e.clientY - box.top) / box.height) * 2 * (MAX_DB + 3)));
  };
  const onKey = (i: number, e: React.KeyboardEvent) => {
    const step = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 3, PageDown: -3 }[e.key];
    if (step === undefined && e.key !== "Home") return;
    e.preventDefault();
    set(i, step === undefined ? 0 : bands[i] + step);
  };
  const quieter = Math.round(-headroom(bands));

  return (
    <>
      <div className="vira-settings-card rounded-xl bg-surface px-4 py-3 flex items-center justify-between gap-6 mb-4">
        <div>
          <div className="text-[14px] font-medium">Equalizer</div>
          <div className="text-[12px] text-muted mt-0.5">Saved on this device, for the headphones or speakers you use here.</div>
        </div>
        <Toggle checked={on} onChange={(v) => setEqualizer({ on: v })} label="Equalizer" />
      </div>

      <div className="flex flex-wrap gap-2 mb-4" role="group" aria-label="Presets">
        {PRESETS.map((p) => (
          <button key={p.name} aria-pressed={on && preset === p} onClick={() => setEqualizer({ on: true, bands: p.bands })} className={cn("btn", on && preset === p && "btn-accent")}>
            {p.name}
          </button>
        ))}
      </div>

      <div className={cn("vira-equalizer rounded-xl bg-surface px-3 pt-4 pb-3 transition-opacity", !on && "opacity-50")}>
        <div ref={graph} className="relative h-[220px] select-none">
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 w-full h-full overflow-visible text-accent">
            {[MAX_DB, 0, -MAX_DB].map((db) => (
              <line key={db} x1={0} x2={W} y1={y(db)} y2={y(db)} stroke="var(--border-subtle)" strokeDasharray={db ? "3 5" : undefined} vectorEffect="non-scaling-stroke" />
            ))}
            <path d={`${curve} L${W},${y(0)} L0,${y(0)} Z`} fill="currentColor" opacity={0.14} />
            <path d={curve} fill="none" stroke="currentColor" strokeWidth={2.5} vectorEffect="non-scaling-stroke" />
          </svg>
          {BANDS.map((band, i) => (
            <div
              key={band.hz}
              role="slider"
              tabIndex={0}
              aria-label={`${band.name}, ${band.label} Hz`}
              aria-orientation="vertical"
              aria-valuemin={-MAX_DB}
              aria-valuemax={MAX_DB}
              aria-valuenow={bands[i]}
              aria-valuetext={`${signed(bands[i])} dB`}
              title={`${band.name}. Double-click to reset.`}
              onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
              onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && drag(i, e)}
              onDoubleClick={() => set(i, 0)}
              onKeyDown={(e) => onKey(i, e)}
              className="group absolute w-11 h-11 -ml-[22px] -mt-[22px] flex items-center justify-center rounded-full text-accent cursor-ns-resize touch-none"
              style={{ left: `${(x(i) / W) * 100}%`, top: `${(y(bands[i]) / H) * 100}%` }}
            >
              <span className="w-[18px] h-[18px] rounded-full bg-current border-[3px] border-[color:var(--bg-surface)] shadow-[0_0_0_2px_currentColor] transition-transform group-hover:scale-110 group-active:scale-125" />
            </div>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-6 text-center">
          {BANDS.map((band, i) => (
            <div key={band.hz} className="min-w-0">
              <div className="text-[13px] font-semibold tabular-nums">{signed(bands[i])}</div>
              <div className="text-[11px] text-muted mt-0.5 truncate">{band.name}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-3 flex items-start justify-between gap-4">
        <p className="text-[12px] text-muted pt-2">
          {on && quieter > 0 ? `Songs play ${quieter} dB quieter so the boost doesn't crackle. Turn the volume up to make up for it.` : "Drag a dot up for more of that sound, or down for less."}
          {/iPhone|iPad/.test(navigator.userAgent) && " On iPhone, music may stop when the screen locks while this is on."}
        </p>
        <button onClick={() => setEqualizer({ bands: BANDS.map(() => 0) })} disabled={preset?.name === "Flat"} className="btn shrink-0 disabled:opacity-40">
          <RotateCcw size={14} /> Reset
        </button>
      </div>
    </>
  );
}
