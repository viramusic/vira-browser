import { memo } from "react";
import WindowControls from "@/components/WindowControls";
import { ViraMark } from "@/components/Icons";
import { cn } from "@/lib/utils";

/** Files in public/covers, by column. */
const WALL = [
  [22, 30, 29, 28, 17],
  [3, 9, 8, 20, 1],
  [31, 12, 23, 10, 14],
  [26, 7, 13, 21, 16],
  [11, 25, 27, 6, 24],
  [19, 2, 4, 5, 18],
];

/** Album covers drifting slowly behind the form. Each column holds its covers twice, so it can loop. */
const CoverWall = memo(function CoverWall() {
  return (
    <div aria-hidden="true" className="absolute inset-0 overflow-hidden select-none pointer-events-none">
      <div className="absolute -inset-x-10 -inset-y-[16%] flex justify-center gap-4 -rotate-6">
        {WALL.map((column, c) => (
          <div key={c} className="grow shrink-0 basis-[270px]">
            <div className="cover-drift" style={{ animationDirection: c % 2 ? "reverse" : "normal", animationDelay: `${c * -23}s` }}>
              {[...column, ...column].map((n, i) => (
                <img key={i} src={`/covers/${n}.webp`} alt="" draggable={false} decoding="async" className="block w-full aspect-square mb-4 rounded-xl bg-[#1b1b1f]" />
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="absolute inset-0 bg-[rgba(10,10,12,0.62)]" />
    </div>
  );
});

interface Props {
  /** Changes with the screen, so the form fades in again. */
  step?: string;
  /** Which step of signing up this is, out of three. */
  progress?: 1 | 2 | 3;
  children: React.ReactNode;
}

/** The page around signing in: the form on a panel, over a wall of album covers. Always dark. */
export default function AuthFrame({ step, progress, children }: Props) {
  return (
    <div
      data-theme="dark"
      data-accent={document.documentElement.dataset.accent}
      style={{ colorScheme: "dark" }}
      className="relative h-full w-full bg-[#0a0a0c] text-primary overflow-hidden"
    >
      <CoverWall />
      <main className="relative h-full overflow-y-auto flex px-4 py-14 max-sm:py-6">
        <div className="m-auto w-full max-w-[420px] rounded-3xl bg-[#121215] p-9 max-sm:px-6 max-sm:py-8">
          <ViraMark size={38} className="text-accent mb-6" />
          {progress && (
            <div role="img" aria-label={`Step ${progress} of 3`} className="mb-5 flex gap-1.5">
              {[1, 2, 3].map((n) => (
                <span key={n} className={cn("h-1 w-9 rounded-full transition-colors", n <= progress ? "bg-[color:var(--accent-strong)]" : "bg-elevated")} />
              ))}
            </div>
          )}
          <div key={step} className="animate-fade-in">
            {children}
          </div>
        </div>
      </main>
      <div data-tauri-drag-region className="drag-region absolute top-0 inset-x-0 h-12 z-10" />
      <div className="absolute top-1 right-1 z-20">
        <WindowControls />
      </div>
    </div>
  );
}
