import { useEffect, useRef } from "react";
import { MARK_PATH } from "@/components/Icons";

// 4x4 ordered-dither matrix: decides which dots appear at a given darkness.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const CELL = 5;

/** The Vira logo, oversized and dithered, fading out to the right. */
export default function HalftoneArt({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const draw = () => {
      const { width, height } = canvas.getBoundingClientRect();
      if (!width || !height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = getComputedStyle(canvas).color;

      // Rasterise the logo at one pixel per dot, cropped well past the edges, then dither it.
      const cols = Math.ceil(width / CELL);
      const rows = Math.ceil(height / CELL);
      const mask = document.createElement("canvas");
      mask.width = cols;
      mask.height = rows;
      const m = mask.getContext("2d", { willReadFrequently: true });
      if (!m) return;
      const scale = (rows * 1.12) / 35;
      m.translate(-cols * 0.16, -rows * 0.04);
      m.scale(scale, scale);
      m.fill(new Path2D(MARK_PATH));
      const px = m.getImageData(0, 0, cols, rows).data;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = c / cols;
          const y = r / rows;
          const inside = px[(r * cols + c) * 4 + 3] / 255;
          const shade = 0.5 + 0.28 * Math.sin(x * 5 + y * 3.5);
          const tone = (inside * shade + (1 - inside) * 0.05) * Math.min(1, (1 - x) * 1.9);
          if (tone > (BAYER[(r % 4) * 4 + (c % 4)] + 0.5) / 16) ctx.fillRect(c * CELL, r * CELL, 2.6, 2.6);
        }
      }
    };

    const resize = new ResizeObserver(draw);
    resize.observe(canvas);
    const theme = new MutationObserver(draw);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => {
      resize.disconnect();
      theme.disconnect();
    };
  }, []);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
