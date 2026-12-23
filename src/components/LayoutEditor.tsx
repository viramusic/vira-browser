import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BookOpen, Copy, ImagePlus, Trash2, X } from "lucide-react";
import { Segmented } from "@/components/Toggle";
import { baseOf, DOCS_URL, OFF_KEYS, problemWith, readPicture, setCustomLayout, TEMPLATES, useCustomLayout, withBase } from "@/lib/customLayout";
import { openLink } from "@/lib/openLink";

/** A panel beside the app for writing a custom layout. The app changes while you type. */
export default function LayoutEditor({ onClose }: { onClose: () => void }) {
  const saved = useCustomLayout();
  const [css, setCss] = useState(saved.css);
  const [message, setMessage] = useState<string | null>(null);
  const [replacing, setReplacing] = useState<(typeof TEMPLATES)[number] | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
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

  const pick = (template: (typeof TEMPLATES)[number]) => {
    if (css.trim() && !TEMPLATES.some((t) => t.css === css)) return setReplacing(template);
    setCss(template.css);
  };

  return createPortal(
    <section
      aria-label="Layout editor"
      className="fixed z-[45] right-3 top-12 bottom-3 w-[400px] max-w-[calc(100vw-24px)] rounded-2xl bg-modal shadow-dialog border border-subtle p-4 flex flex-col gap-3 animate-scale-in"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-[16px] font-semibold text-primary">Your layout</h2>
        <button onClick={onClose} aria-label="Close" className="icon-btn">
          <X size={17} />
        </button>
      </div>

      <div className="flex items-center justify-between gap-3">
        <span className="text-[13px] text-muted">Built on</span>
        <Segmented
          label="Built on"
          value={baseOf(css)}
          options={[
            { id: "classic", label: "Classic" },
            { id: "float", label: "Float" },
            { id: "studio", label: "Studio" },
          ]}
          onChange={(base) => setCss(withBase(css, base))}
        />
      </div>

      <div className="flex items-center justify-between gap-3 min-h-8">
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
            <span className="text-[13px] text-muted">Start from</span>
            <span className="flex gap-1.5">
              {TEMPLATES.map((t) => (
                <button key={t.name} onClick={() => pick(t)} className="btn px-3">{t.name}</button>
              ))}
            </span>
          </>
        )}
      </div>

      <textarea
        value={css}
        onChange={(e) => setCss(e.target.value)}
        aria-label="Layout CSS"
        aria-describedby="layout-status"
        aria-invalid={problem !== null}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        placeholder={".vira-player {\n  order: -1;\n}"}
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
    </section>,
    document.body,
  );
}
