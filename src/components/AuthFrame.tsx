import HalftoneArt from "@/components/HalftoneArt";
import WindowControls from "@/components/WindowControls";
import { ViraMark } from "@/components/Icons";

/** The page around signing in: artwork on the left, a narrow column on the right. */
export default function AuthFrame({ step, children }: { step?: string; children: React.ReactNode }) {
  return (
    <div className="relative h-full w-full bg-app text-primary overflow-hidden">
      <HalftoneArt className="absolute left-0 top-0 h-full w-1/2 text-primary opacity-30 max-lg:hidden" />
      <div className="absolute top-0 inset-x-0 h-12 z-20 flex items-start pt-1 pr-1">
        <ViraMark size={34} className="absolute left-6 top-6" />
        <div data-tauri-drag-region className="drag-region flex-1 h-full" />
        <WindowControls />
      </div>

      <div className="relative h-full lg:ml-[50%] overflow-y-auto flex">
        <div key={step} className="m-auto w-full max-w-[408px] px-6 py-16 animate-fade-in">
          {children}
        </div>
      </div>
    </div>
  );
}
