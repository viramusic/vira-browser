import { useEffect, useRef } from "react";

const CELL = 6;
const FRAME_MS = 1000 / 20;

/** Halftone ring that breathes while music plays. Rests when paused or when another window is in front. */
export default function WaveCanvas({ className, playing = false }: { className?: string; playing?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const playingRef = useRef(playing);
  playingRef.current = playing;
  const startRef = useRef(() => {});
  useEffect(() => startRef.current(), [playing]);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const root = document.documentElement;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    let width = 0;
    let height = 0;
    let raf = 0;
    let last = 0;
    let phase = 0;
    let energy = 0;

    // The parts of each dot that don't change between frames.
    let dots: { x: number; y: number; dist: number; angle: number; edge: number }[] = [];
    const layout = () => {
      dots = [];
      const cx = width / 2;
      const cy = height / 2;
      for (let y = CELL / 2; y < height; y += CELL) {
        for (let x = CELL / 2; x < width; x += CELL) {
          const dx = (x - cx) / (width * 0.5);
          const dy = (y - cy) / (height * 0.5);
          const dist = Math.hypot(dx, dy);
          const angle = Math.atan2(dy, dx);
          if (dist < 1) dots.push({ x, y, dist, angle, edge: Math.min(1, (1 - dist) * 5) });
        }
      }
    };
    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      ctx.beginPath();
      for (const { x, y, dist, angle, edge } of dots) {
        const wobble = Math.sin(angle * 3 + phase) * (0.04 + energy * 0.05) + Math.sin(angle * 2 - phase * 0.7) * 0.04;
        const off = dist - (0.58 + wobble);
        // Sharp on the inside, long falloff outside.
        const tone = Math.exp(-(off * off) / (off < 0 ? 0.022 : 0.05)) * edge;
        const radius = tone * CELL * 0.46;
        if (radius < 0.35) continue;
        // The smallest dots look the same as squares, which are much cheaper to draw.
        if (radius < 0.9) {
          ctx.rect(x - radius * 0.89, y - radius * 0.89, radius * 1.78, radius * 1.78);
          continue;
        }
        ctx.moveTo(x + radius, y);
        ctx.arc(x, y, radius, 0, Math.PI * 2);
      }
      ctx.fill();
    };

    const paint = () => {
      ctx.fillStyle = getComputedStyle(canvas).color;
      draw();
    };
    const still = () => media.matches || root.dataset.reducedMotion === "true";
    const resting = () => still() || document.visibilityState !== "visible" || !document.hasFocus();
    const frame = (now: number) => {
      // Calm down after a pause, then stop until something changes.
      if (resting() || (!playingRef.current && energy < 0.02)) return;
      raf = requestAnimationFrame(frame);
      const dt = now - last;
      if (dt < FRAME_MS) return;
      last = now;
      energy += ((playingRef.current ? 1 : 0) - energy) * 0.05;
      phase += (Math.min(dt, 100) / 1000) * (0.5 + energy * 1.4);
      draw();
    };
    const start = () => {
      cancelAnimationFrame(raf);
      paint();
      raf = requestAnimationFrame(frame);
    };

    const resize = new ResizeObserver(() => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = rect.width;
      height = rect.height;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      layout();
      start();
    });
    resize.observe(canvas);
    const theme = new MutationObserver(start);
    theme.observe(root, { attributes: true, attributeFilter: ["data-theme", "data-accent", "data-reduced-motion", "data-custom"] });
    document.addEventListener("visibilitychange", start);
    window.addEventListener("focus", start);
    startRef.current = start;
    media.addEventListener("change", start);
    return () => {
      cancelAnimationFrame(raf);
      resize.disconnect();
      theme.disconnect();
      document.removeEventListener("visibilitychange", start);
      window.removeEventListener("focus", start);
      media.removeEventListener("change", start);
    };
  }, []);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
