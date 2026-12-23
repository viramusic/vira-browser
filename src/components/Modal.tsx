import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

/** Dimmed, blurred backdrop that closes on click or Escape and returns focus when it goes away. */
export function Backdrop({
  onClose,
  label,
  blur = true,
  className,
  children,
}: {
  onClose: () => void;
  label: string;
  blur?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const root = ref.current;
    if (root && !root.contains(document.activeElement)) root.focus();
    const onKey = (e: KeyboardEvent) => {
      // Only the top-most dialog reacts.
      const dialogs = document.querySelectorAll('[role="dialog"]');
      if (dialogs[dialogs.length - 1] !== root) return;
      if (e.key === "Escape" && !e.defaultPrevented) closeRef.current();
      if (e.key === "Tab" && root) {
        const items = [...root.querySelectorAll<HTMLElement>("button, input, textarea, select, a[href]")].filter(
          (el) => !el.hasAttribute("disabled") && el.tabIndex >= 0 && el.offsetParent,
        );
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && (document.activeElement === first || document.activeElement === root)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, []);

  return createPortal(
    <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={label} className={cn("fixed inset-0 z-50 flex outline-none", className)}>
      <div className={cn("vira-backdrop", "absolute inset-0 bg-black/25 animate-fade-in", blur && "backdrop-blur-[6px]")} onClick={onClose} />
      {children}
    </div>,
    document.body,
  );
}

export default function Modal({
  open,
  title,
  onClose,
  children,
  wide,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  if (!open) return null;
  return (
    <Backdrop onClose={onClose} label={title} className="items-center justify-center p-6">
      <div
        className={cn(
          "vira-dialog relative w-full max-h-full overflow-y-auto bg-modal rounded-2xl shadow-dialog animate-scale-in p-5",
          wide ? "max-w-[640px]" : "max-w-[460px]",
        )}
      >
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-[17px] font-semibold text-primary">{title}</h2>
          <button onClick={onClose} className="icon-btn" aria-label="Close">
            <X size={17} />
          </button>
        </div>
        {children}
      </div>
    </Backdrop>
  );
}
