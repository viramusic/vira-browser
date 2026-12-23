import { useEffect, useRef, useState } from "react";
import { ExternalLink } from "lucide-react";
import AuthFrame from "@/components/AuthFrame";
import { findInbox, openInbox, refreshUser, resendVerification, type AuthUser, type Inbox } from "@/lib/auth";

const CHECK_MS = 4000;
const WAIT_S = 60;

/** Shown until someone opens the link in the email. Then the app carries on by itself. */
export default function VerifyEmailView({ user, onUser, onLogout }: { user: AuthUser; onUser: (user: AuthUser | null) => void; onLogout: () => Promise<void> }) {
  const [inbox, setInbox] = useState<Inbox | null>(null);
  const [wait, setWait] = useState(WAIT_S);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);
  const onUserRef = useRef(onUser);
  onUserRef.current = onUser;

  useEffect(() => {
    let mounted = true;
    void findInbox().then((found) => mounted && setInbox(found));
    let busy = false;
    const check = async () => {
      if (busy) return;
      busy = true;
      const next = await refreshUser().catch(() => undefined);
      busy = false;
      // Null means this sign-up was replaced or signed out, so start again.
      if (mounted && (next === null || next?.emailVerified)) onUserRef.current(next);
    };
    const timer = window.setInterval(() => void check(), CHECK_MS);
    const onFocus = () => void check(); // back from their inbox
    window.addEventListener("focus", onFocus);
    return () => {
      mounted = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  const waiting = wait > 0;
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => setWait((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [waiting]);

  const again = async () => {
    setSending(true);
    setMessage(null);
    const result = await resendVerification();
    setSending(false);
    if (result.ok) setMessage({ text: "Sent. It can take a minute to arrive." });
    else if (!result.wait) setMessage({ text: result.message, bad: true });
    if (result.ok || result.wait) setWait(result.wait ?? WAIT_S);
  };

  return (
    <AuthFrame progress={3}>
      <h1 className="text-[30px] font-bold leading-tight tracking-[-0.035em]">Check your email</h1>
      <p className="mt-1.5 text-[15px] leading-6 text-muted">
        We sent a link to <span className="font-medium text-primary break-all">{user.email}</span>. Open it and Vira will carry on here.
      </p>
      {inbox && (
        <button type="button" onClick={() => openInbox(inbox)} className="btn btn-accent h-[50px] w-full rounded-xl mt-7 text-[15px] font-semibold">
          Open {inbox.name} <ExternalLink size={15} />
        </button>
      )}
      <button
        type="button"
        disabled={waiting || sending}
        onClick={() => void again()}
        className={`btn h-[50px] w-full rounded-xl ${inbox ? "mt-2.5" : "mt-7"} text-[14px] tabular-nums bg-elevated font-semibold hover:bg-elevated-2`}
      >
        {sending ? "Sending…" : waiting ? `Send it again in ${wait}s` : "Send it again"}
      </button>
      <p role="status" className={`mt-3 min-h-[20px] text-[13px] ${message?.bad ? "text-danger" : "text-muted"}`}>
        {message?.text ?? "Can't find it? Look in your spam folder."}
      </p>
      <p className="mt-5 text-[13px] text-muted">
        Wrong address?{" "}
        <button type="button" onClick={() => void onLogout()} className="font-semibold text-accent hover:underline">
          Use a different one
        </button>
      </p>
    </AuthFrame>
  );
}
