import { cn } from "@/lib/utils";

export default function Toggle({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-[22px] w-[38px] shrink-0 items-center rounded-full transition-colors duration-150",
        checked ? "bg-accent-strong" : "bg-[color:var(--border-strong)]",
        disabled && "opacity-50 cursor-not-allowed",
      )}
    >
      <span
        className={cn("h-[18px] w-[18px] rounded-full shadow-sm transition-transform duration-150", checked ? "translate-x-[18px]" : "translate-x-[2px]")}
        style={{ background: checked ? "var(--knob)" : "#fff" }}
      />
    </button>
  );
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: Array<{ id: T; label: string }>;
  onChange: (next: T, e: React.MouseEvent) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex p-[3px] rounded-[10px] bg-elevated shrink-0">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={(e) => onChange(o.id, e)}
          className={cn(
            "h-7 px-3 rounded-lg text-[13px] font-medium whitespace-nowrap transition-colors",
            value === o.id ? "bg-elevated-2 text-primary" : "text-muted hover:text-primary",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
