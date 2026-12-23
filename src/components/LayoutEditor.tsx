import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BookOpen, Copy, ImagePlus, MousePointerClick, Trash2, X } from "lucide-react";
import { DOCS_URL, OFF_KEYS, problemWith, readPicture, setCustomLayout, TEMPLATES, useCustomLayout } from "@/lib/customLayout";
import { openLink } from "@/lib/openLink";

const PART = /(?:^|\s)(vira-[a-z-]+)/;

/** The nearest part a custom layout can name, and its name. */
function partAt(target: EventTarget | null): { el: Element; name: string } | null {
  const el = target instanceof Element ? target.closest('[class*="vira-"]') : null;
  const name = el && PART.exec(el.getAttribute("class") ?? "")?.[1];
  return el && name ? { el, name } : null;
}

/** Click something in the app to get its name. Everything else ignores the click. */
function Picker({ ignore, onPick, onStop }: { ignore: React.RefObject<HTMLElement>; onPick: (name: string) => void; onStop: () => void }) {
  const [over, setOver] = useState<{ name: string; box: DOMRect } | null>(null);
  const handlers = useRef({ onPick, onStop });
  handlers.current = { onPick, onStop };

  useEffect(() => {
    const inside = (e: Event) => ignore.current?.contains(e.target as Node);
    const move = (e: PointerEvent) => {
      const part = inside(e) ? null : partAt(e.target);
      setOver(part && { name: part.name, box: part.el.getBoundingClientRect() });
    };
    const swallow = (e: Event) => {
      if (inside(e)) return;
      e.preventDefault();
      e.stopPropagation();
      // Greyed-out buttons never send a click, so pick those when the pointer lifts.
      const off = e.type === "pointerup" && (e.target as Element | null)?.closest?.(":disabled");
      if (e.type !== "click" && !off) return;
      const part = partAt(e.target);
      if (part) handlers.current.onPick(part.name);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      handlers.current.onStop();
    };
    const clicks = ["pointerdown", "mousedown", "pointerup", "mouseup", "click", "dblclick", "contextmenu"];
    window.addEventListener("pointermove", move, true);
    window.addEventListener("keydown", key, true);
    clicks.forEach((c) => window.addEventListener(c, swallow, true));
    return () => {
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("keydown", key, true);
      clicks.forEach((c) => window.removeEventListener(c, swallow, true));
    };
  }, [ignore]);

  if (!over) return null;
  const { box, name } = over;
  return (
    <div aria-hidden="true" className="fixed z-[96] pointer-events-none rounded-md" style={{ left: box.left, top: box.top, width: box.width, height: box.height, outline: "2px solid #4c8dff", background: "rgba(76, 141, 255, 0.16)" }}>
      <span className="absolute left-0 rounded-md px-2 py-1 text-[12px] font-medium whitespace-nowrap" style={{ background: "#2563eb", color: "#fff", ...(box.top > 34 ? { bottom: "calc(100% + 4px)" } : { top: 4 }) }}>
        .{name}
      </span>
    </div>
  );
}

/** A panel beside the app for writing a custom layout. The app changes while you type. */
export default function LayoutEditor({ onClose }: { onClose: () => void }) {
  const saved = useCustomLayout();
  const [css, setCss] = useState(saved.css);
  const [message, setMessage] = useState<string | null>(null);
  const [replacing, setReplacing] = useState<(typeof TEMPLATES)[number] | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [picking, setPicking] = useState(false);
  /** The text to select once the change below is on screen. */
  const select = useRef<[number, number] | null>(null);
  const problem = problemWith(css);

  // Only working CSS is saved, so half-typed rules never take the current look away.
  const latest = useRef(css);
  latest.current = css;
  const save = () => {
    if (!problemWith(latest.current)) setCustomLayout({ css: latest.current });
  };
  useEffect(() => {
    const t = window.setTimeout(save, 300);
    return () => window.clearTimeout(t);
  }, [css]);
  useEffect(() => save, []);

  useEffect(() => {
    const text = textRef.current;
    if (!select.current || !text) return;
    text.focus();
    text.setSelectionRange(...select.current);
    // Browsers only scroll to the cursor while typing, so do it here.
    const line = css.slice(0, select.current[0]).split("\n").length;
    text.scrollTop = Math.max(0, (line - 4) * parseFloat(getComputedStyle(text).lineHeight));
    select.current = null;
  }, [css, picking]);

  /** Go to the part's rule, or write an empty one at the end. */
  const edit = (name: string) => {
    setPicking(false);
    const rule = new RegExp(`(^|[\\s,}])\\.${name}\\s*\\{`).exec(css);
    if (rule) {
      const at = rule.index + rule[0].length;
      select.current = [at, at];
      return;
    }
    const start = `${css.trimEnd()}${css.trim() ? "\n\n" : ""}.${name} {\n  `;
    select.current = [start.length, start.length];
    setCss(`${start}\n}\n`);
  };

  const pick = (template: (typeof TEMPLATES)[number]) => {
    if (css.trim() && !TEMPLATES.some((t) => t.css === css)) return setReplacing(template);
    setCss(template.css);
  };

  return createPortal(
    <section
      ref={panelRef}
      aria-label="Layout editor"
      className="fixed z-[92] right-3 top-12 bottom-3 w-[420px] max-w-[calc(100vw-24px)] rounded-2xl bg-modal shadow-dialog border border-subtle p-4 flex flex-col gap-3 animate-scale-in"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-[16px] font-semibold text-primary">Your layout</h2>
        <button onClick={onClose} aria-label="Close" className="icon-btn">
          <X size={17} />
        </button>
      </div>

      <div className="flex items-start justify-between gap-3 min-h-8">
        {replacing ? (
          <>
            <span className="text-[13px] text-primary">Replace what you wrote with {replacing.name}?</span>
            <span className="flex gap-1.5">
              <button onClick={() => setReplacing(null)} className="btn px-3">Keep</button>
              <button onClick={() => { setCss(replacing.css); setReplacing(null); }} className="btn btn-accent px-3">Replace</button>
            </span>
          </>
        ) : (
          <>
            <span className="text-[13px] text-muted shrink-0 leading-8">Start with</span>
            <span className="flex flex-wrap justify-end gap-1.5">
              {TEMPLATES.map((t) => (
                <button key={t.name} onClick={() => pick(t)} className="btn px-3">{t.name}</button>
              ))}
            </span>
          </>
        )}
      </div>

      <button onClick={() => setPicking((p) => !p)} aria-pressed={picking} className={picking ? "btn btn-accent" : "btn"}>
        <MousePointerClick size={15} /> {picking ? "Click any part of the app, or press Esc" : "Pick something to edit"}
      </button>

      <textarea
        ref={textRef}
        value={css}
        onChange={(e) => setCss(e.target.value)}
        aria-label="Layout CSS"
        aria-describedby="layout-status"
        aria-invalid={problem !== null}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        placeholder={".vira-play {\n  border-radius: 8px;\n}"}
        className="flex-1 min-h-0 resize-none rounded-xl bg-surface border border-subtle focus:border-[color:var(--border-strong)] p-3 text-primary text-[12.5px] leading-[1.6] select-text"
        style={{ fontFamily: '"Cascadia Code", Consolas, ui-monospace, monospace', tabSize: 2 }}
      />

      <p id="layout-status" role="status" className="text-[12px] leading-[1.5] min-h-[36px]">
        {problem ? <span className="text-danger">{problem}</span> : <span className="text-muted">{message ?? `Saved as you type. ${OFF_KEYS} turns your layout off if something goes wrong.`}</span>}
      </p>

      <div className="flex items-center gap-1.5">
        <button onClick={() => fileRef.current?.click()} className="btn px-3">
          <ImagePlus size={14} /> {saved.picture ? "Change picture" : "Add picture"}
        </button>
        {saved.picture && (
          <button onClick={() => { setCustomLayout({ picture: null }); setMessage("Picture removed."); }} aria-label="Remove picture" title="Remove picture" className="btn px-2.5">
            <Trash2 size={14} />
          </button>
        )}
        <button
          disabled={!css.trim()}
          onClick={() =>
            void navigator.clipboard.writeText(css).then(
              () => setMessage("Copied. Paste it anywhere to share your layout."),
              () => setMessage("Couldn't copy. Select the text and copy it instead."),
            )
          }
          className="btn px-3"
        >
          <Copy size={14} /> Copy
        </button>
        <a href={DOCS_URL} target="_blank" rel="noreferrer" onClick={openLink} className="btn px-3 ml-auto">
          <BookOpen size={14} /> Guide
        </a>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={async (e) => {
          const input = e.currentTarget;
          const file = input.files?.[0];
          input.value = "";
          if (!file) return;
          try {
            const ok = setCustomLayout({ picture: await readPicture(file) });
            setMessage(ok ? "Picture added. Use var(--picture) to place it." : "That picture is too big. Try a smaller one.");
          } catch {
            setMessage("Couldn't open that picture. Try a JPG or PNG.");
          }
        }}
      />
      {picking && createPortal(<Picker ignore={panelRef} onPick={edit} onStop={() => setPicking(false)} />, document.body)}
    </section>,
    document.body,
  );
}
