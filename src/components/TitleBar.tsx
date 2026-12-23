import { ChevronLeft, ChevronRight } from "lucide-react";
import WindowControls from "@/components/WindowControls";

export default function TitleBar({
  canBack,
  canForward,
  onBack,
  onForward,
}: {
  canBack: boolean;
  canForward: boolean;
  onBack: () => void;
  onForward: () => void;
}) {
  const nav = "w-8 h-7 inline-flex items-center justify-center rounded-lg hover:bg-hover disabled:opacity-30 disabled:hover:bg-transparent transition-colors";
  return (
    <header className="vira-topbar h-9 flex items-center shrink-0 pr-1 pl-1">
      <button aria-label="Back" disabled={!canBack} onClick={onBack} className={nav}>
        <ChevronLeft size={17} />
      </button>
      <button aria-label="Forward" disabled={!canForward} onClick={onForward} className={nav}>
        <ChevronRight size={17} />
      </button>
      <div data-tauri-drag-region className="drag-region flex-1 h-full" />
      <WindowControls />
    </header>
  );
}
