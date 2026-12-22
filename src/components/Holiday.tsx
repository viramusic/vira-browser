import { useEffect, useRef, useSyncExternalStore } from "react";

/** December 1 to January 6: when the Christmas theme shows, if it's turned on in Settings. */
export function isHolidaySeason(now = new Date()): boolean {
  const m = now.getMonth();
  return m === 11 || (m === 0 && now.getDate() <= 6);
}

const BULBS = ["#ff4d5e", "#ffd25a", "#3ddc84", "#5ab0ff"];

const onResize = (change: () => void) => {
  window.addEventListener("resize", change);
  return () => window.removeEventListener("resize", change);
};

/** A string of fairy lights along the top, drawn to the window's real width so the bulbs keep their shape. */
function Lights({ still }: { still: boolean }) {
  const width = useSyncExternalStore(onResize, () => window.innerWidth, () => 0);
  const count = Math.max(1, Math.round(width / 38));
  const step = width / count;
  // Tells the page how much room to leave, so the lights never hang over text.
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--lights", "20px");
    return () => void root.style.removeProperty("--lights");
  }, []);
  return (
    <svg aria-hidden="true" className="holiday-lights pointer-events-none fixed left-0 top-[env(safe-area-inset-top)] z-[75] overflow-visible" width={width} height={20}>
      <path
        d={`M0 1 ${Array.from({ length: count }, (_, i) => `Q${(i + 0.5) * step} 11 ${(i + 1) * step} 1`).join(" ")}`}
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.45"
        strokeWidth="1.2"
      />
      {Array.from({ length: count }, (_, i) => (
        <ellipse
          key={i}
          cx={(i + 0.5) * step}
          cy={11}
          rx={3}
          ry={4.5}
          fill={BULBS[i % BULBS.length]}
          className={still ? undefined : "holiday-bulb"}
          style={{ animationDelay: `${(i * 0.37) % 2.4}s` }}
        />
      ))}
    </svg>
  );
}

/** Gently falling snow, drawn on one canvas. Light snow on dark themes, soft blue-grey on light ones. */
function Snow() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let w = 0;
    let h = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);
    // About one flake per 14,000 square pixels: noticeable, never busy.
    const flakes = Array.from({ length: Math.round((w * h) / 14000) + 20 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 0.8 + Math.random() * 2.2,
      speed: 0.25 + Math.random() * 0.6,
      drift: Math.random() * Math.PI * 2,
    }));
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min((now - last) / 16.7, 3);
      last = now;
      const dark = document.documentElement.dataset.theme === "dark";
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = dark ? "rgba(255,255,255,0.8)" : "rgba(120,145,185,0.45)";
      ctx.beginPath();
      for (const f of flakes) {
        f.y += f.speed * f.r * 0.6 * dt;
        f.drift += 0.01 * dt;
        f.x += Math.sin(f.drift) * 0.35 * dt;
        if (f.y > h + 4) {
          f.y = -4;
          f.x = Math.random() * w;
        }
        ctx.moveTo(f.x + f.r, f.y);
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      }
      ctx.fill();
      frame = requestAnimationFrame(tick);
    };
    // Hidden windows don't need snow.
    const onVisible = () => {
      cancelAnimationFrame(frame);
      if (!document.hidden) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 z-[75] h-full w-full" />;
}

/** The Christmas theme: snow and fairy lights over whichever layout and theme is picked. */
export default function Holiday({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <>
      {!reducedMotion && <Snow />}
      <Lights still={reducedMotion} />
    </>
  );
}
