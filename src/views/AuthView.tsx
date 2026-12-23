import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, CircleAlert, ExternalLink, Eye, EyeOff } from "lucide-react";
import AuthFrame from "@/components/AuthFrame";
import { saveProfile } from "@/lib/profile";
import { isTauri } from "@/lib/utils";
import { apiLogin, apiRegister, cancelOAuth, checkResetToken, consumeOAuthCallback, isValidEmail, LinkExpiredError, linkOAuth, LinkRequiredError, openInbox, passwordStrength, requestPasswordReset, resetPassword, signInWithOAuth, type AuthUser, type Inbox, type OAuthLink } from "@/lib/auth";

type AuthMode = "login" | "register" | "profile" | "forgot" | "sent" | "reset" | "done" | "expired" | "link";
interface Props {
  /** From a reset link. Shows the page for choosing a new password. */
  resetToken?: string | null;
  onAuthenticated: (user: AuthUser) => void;
}

const USERNAME = /^[a-z0-9._-]{2,40}$/;

function GoogleIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#EA4335" d="M12 10.2v3.9h5.4c-.24 1.25-.96 2.31-2.04 3.02l3.3 2.56c1.93-1.78 3.04-4.4 3.04-7.5 0-.72-.06-1.41-.19-2.08H12Z"/>
      <path fill="#34A853" d="M12 22c2.7 0 4.97-.9 6.63-2.43l-3.3-2.56c-.9.61-2.06.98-3.33.98-2.56 0-4.73-1.73-5.5-4.06H3.09v2.64A9.996 9.996 0 0 0 12 22Z"/>
      <path fill="#4A90E2" d="M6.5 13.93A6.01 6.01 0 0 1 6.18 12c0-.67.12-1.32.32-1.93V7.43H3.09A9.996 9.996 0 0 0 2 12c0 1.61.39 3.14 1.09 4.57l3.41-2.64Z"/>
      <path fill="#FBBC05" d="M12 5.96c1.47 0 2.79.51 3.83 1.5l2.87-2.87C16.96 2.99 14.69 2 12 2A9.996 9.996 0 0 0 3.09 7.43l3.41 2.64c.77-2.33 2.94-4.11 5.5-4.11Z"/>
    </svg>
  );
}
function DiscordIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="#5865F2" aria-hidden="true">
      <path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z" />
    </svg>
  );
}

const inputClass =
  "field h-[50px] rounded-xl px-4 text-[15px] bg-surface border-[color:var(--border-subtle)] transition-shadow focus:border-[color:var(--accent-strong)] focus:shadow-[0_0_0_3px_var(--accent-soft)]";
const quietButton = "btn h-[50px] rounded-xl text-[15px] bg-elevated font-semibold hover:bg-elevated-2";

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-2 text-[13px] font-medium text-primary/80">{label}</p>
      {children}
      {hint && <p className="mt-1.5 text-[12px] text-muted">{hint}</p>}
    </div>
  );
}

function PasswordInput({ label, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input {...props} aria-label={label} type={visible ? "text" : "password"} className={`${inputClass} pr-11`} />
      <button type="button" onClick={() => setVisible((v) => !v)} aria-label={visible ? "Hide password" : "Show password"} className="icon-btn absolute right-2 top-[9px]">
        {visible ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
}

const COPY: Record<AuthMode, { title: string; sub?: string; progress?: 1 | 2 | 3 }> = {
  login: { title: "Sign in to Vira" },
  register: { title: "Create your account", progress: 1 },
  profile: { title: "Pick a name", sub: "You can change your display name later.", progress: 2 },
  forgot: { title: "Forgot your password?", sub: "Enter your email and we'll send you a link to choose a new one." },
  sent: { title: "Check your email" },
  reset: { title: "Choose a new password" },
  done: { title: "Password changed", sub: "You're signed in here. Your other devices were signed out, so use the new password on them." },
  expired: { title: "This link doesn't work any more", sub: "Reset links work once, for one hour. Get a new one and try again." },
  link: { title: "You already have an account" }, // the text depends on the email and provider
};

export default function AuthView({ onAuthenticated, resetToken = null }: Props) {
  const initialMode: AuthMode = resetToken !== null ? "reset" : typeof window !== "undefined" && window.location.pathname === "/register" ? "register" : "login";
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState("");
  const [link, setLink] = useState<OAuthLink | null>(null);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<"google" | "discord" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [inbox, setInbox] = useState<Inbox | null>(null);
  const [wait, setWait] = useState(0);
  const [resetUser, setResetUser] = useState<AuthUser | null>(null);

  const strength = useMemo(() => passwordStrength(password), [password]);

  useEffect(() => {
    setError(null);
    setLoading(false);
    setOauthLoading(null);
    if (mode === "reset") return; // the token is in the address, and reloading should still work
    if (typeof window !== "undefined" && !window.location.search.includes("window=")) {
      const path = mode === "register" ? "/register" : "/login";
      // Keep the query and hash: a Google or Discord sign-in returns its token there.
      if (window.location.pathname !== path) window.history.replaceState({}, "", path + window.location.search + (window.location.pathname === "/reset" ? "" : window.location.hash));
    }
  }, [mode]);

  const finishAuth = (user: AuthUser) => { onAuthenticated(user); };
  const oauthBusy = oauthLoading !== null;

  const askToLink = (e: LinkRequiredError) => {
    setPassword("");
    setLink(e.link);
    setMode("link");
  };

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const user = await consumeOAuthCallback();
        if (mounted && user) onAuthenticated(user);
      } catch (e: any) {
        if (!mounted) return;
        if (e instanceof LinkRequiredError) askToLink(e);
        else setError(e?.message || "Sign-in failed.");
      }
    })();
    return () => { mounted = false; };
  }, [onAuthenticated]);

  const handleOAuth = async (provider: "google" | "discord") => {
    setError(null);
    setOauthLoading(provider);
    try {
      const user = await signInWithOAuth(provider);
      if (user) finishAuth(user);
    } catch (e: any) {
      if (e instanceof LinkRequiredError) askToLink(e);
      else setError(e?.message || `${provider} sign-in is not available yet.`);
    } finally {
      setOauthLoading(null);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault(); setError(null);
    const em = email.trim().toLowerCase();
    if (!isValidEmail(em)) return setError("Enter a valid email address.");
    if (password.length < 8) return setError("Enter your password (at least 8 characters).");
    setLoading(true);
    try {
      const session = await apiLogin(em, password);
      finishAuth(session.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed. Make sure the Vira API is running.");
    } finally {
      setLoading(false);
    }
  };

  const handleLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!link) return;
    setError(null);
    if (!password) return setError("Enter your password.");
    setLoading(true);
    try {
      finishAuth(await linkOAuth(link.token, password));
    } catch (err) {
      setPassword("");
      setError(err instanceof Error ? err.message : "Couldn't link your account. Try again.");
    } finally {
      setLoading(false);
    }
  };

  const waiting = wait > 0;
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => setWait((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [waiting]);

  const handleForgot = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);
    const em = email.trim().toLowerCase();
    if (!isValidEmail(em)) return setError("Enter a valid email address.");
    setLoading(true);
    try {
      setInbox(await requestPasswordReset(em));
      setWait(60);
      setMode("sent");
    } catch (err) {
      setError(err instanceof Error ? err.message : "The email couldn't be sent. Try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (resetToken === null) return;
    let mounted = true;
    checkResetToken(resetToken).then(
      (address) => mounted && setEmail(address),
      (err) => {
        if (!mounted) return;
        if (err instanceof LinkExpiredError) setMode("expired");
        else setError(err?.message || "Something went wrong. Reload the page and try again.");
      },
    );
    return () => { mounted = false; };
  }, [resetToken]);

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!strength.ok) return setError(strength.message);
    if (password !== confirmPassword) return setError("Passwords do not match.");
    setLoading(true);
    try {
      setResetUser(await resetPassword(resetToken ?? "", password));
      setMode("done");
    } catch (err) {
      if (err instanceof LinkExpiredError) setMode("expired");
      else setError(err instanceof Error ? err.message : "Couldn't save your password. Try again.");
    } finally {
      setLoading(false);
    }
  };
  const linkName = link?.provider === "discord" ? "Discord" : "Google";

  const handleCredentials = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const em = email.trim().toLowerCase();
    if (!isValidEmail(em)) return setError("Enter a valid email address.");
    if (!strength.ok) return setError(strength.message);
    if (password !== confirmPassword) return setError("Passwords do not match.");
    if (!username) setUsername(em.split("@")[0].replace(/[^a-z0-9._-]/g, "").slice(0, 40));
    setMode("profile");
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!USERNAME.test(username)) return setError("Use at least 2 letters or numbers for your username. Dots, dashes and underscores are fine too.");
    setLoading(true);
    const em = email.trim().toLowerCase();
    try {
      const session = await apiRegister(em, password, username);
      if (displayName.trim()) saveProfile(session.user.email, { displayName: displayName.trim() });
      finishAuth(session.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed. Make sure the Vira API is running.");
    } finally {
      setLoading(false);
    }
  };

  const go = (next: AuthMode) => {
    setPassword("");
    setConfirmPassword("");
    setMode(next);
  };
  const submit = (label: string, busy: string) => (
    <button type="submit" disabled={loading || oauthBusy} className="btn btn-accent h-[50px] w-full rounded-xl text-[15px] font-semibold">
      {loading ? busy : label}
    </button>
  );
  const problem = error && (
    <p role="alert" className="flex items-start gap-2.5 rounded-xl px-3.5 py-3 text-[13.5px] leading-5 text-danger bg-[color:color-mix(in_srgb,var(--danger)_12%,transparent)]">
      <CircleAlert size={16} className="mt-0.5 shrink-0" /> {error}
    </p>
  );
  const emailField = (
    <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" autoComplete="email" spellCheck={false} aria-label="Email" className={inputClass} />
  );
  const oauth = (
    <>
      <div className="grid grid-cols-2 gap-2.5">
        {(["google", "discord"] as const).map((p) => (
          <button key={p} type="button" disabled={oauthBusy} onClick={() => void handleOAuth(p)} className={quietButton}>
            {p === "google" ? <GoogleIcon /> : <DiscordIcon />} {oauthLoading === p ? "Connecting…" : p === "google" ? "Google" : "Discord"}
          </button>
        ))}
      </div>
      {oauthBusy && isTauri() && (
        <p role="status" className="mt-3 text-[13px] text-muted">
          Finish signing in in your browser.{" "}
          <button type="button" onClick={() => void cancelOAuth()} className="font-medium text-primary hover:underline">
            Cancel
          </button>
        </p>
      )}
      <p className="my-4 text-center text-[13px] text-muted">or</p>
    </>
  );
  const switchTo = (question: string, label: string, next: AuthMode) => (
    <p className="mt-6 text-[14px] text-muted">
      {question}{" "}
      <button type="button" onClick={() => go(next)} className="font-semibold text-accent hover:underline">
        {label}
      </button>
    </p>
  );

  return (
    <AuthFrame step={mode} progress={COPY[mode].progress}>
      <h1 className="text-[30px] font-bold leading-tight tracking-[-0.035em]">{COPY[mode].title}</h1>
      <div className="mt-1.5 mb-6 text-[15px] leading-6 text-muted">
        {mode === "link" && link ? (
          <>
            <span className="text-primary font-medium break-all">{link.email}</span> is already used by a Vira account. Enter your Vira password to link {linkName} to it.
          </>
        ) : mode === "sent" ? (
          <>
            If <span className="text-primary font-medium break-all">{email.trim().toLowerCase()}</span> has a Vira account, a link is on its way. It works for one hour.
          </>
        ) : mode === "reset" ? (
          email && <>For <span className="text-primary font-medium break-all">{email}</span>. Every other device will be signed out.</>
        ) : (
          COPY[mode].sub
        )}
      </div>

      {mode === "login" && (
        <>
          {oauth}
          <form onSubmit={handleLogin} className="space-y-2.5">
            {emailField}
            <PasswordInput label="Password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
            {problem}
            {submit("Sign in", "Signing in…")}
          </form>
          <div className="mt-5 flex items-center justify-between text-[13.5px] text-muted">
            <p>
              New here?{" "}
              <button type="button" onClick={() => go("register")} className="font-semibold text-accent hover:underline">
                Create account
              </button>
            </p>
            <button type="button" onClick={() => go("forgot")} className="hover:text-primary">
              Forgot password?
            </button>
          </div>
        </>
      )}

      {mode === "register" && (
        <>
          {oauth}
          <form onSubmit={handleCredentials} className="space-y-2.5">
            {emailField}
            <div>
              <PasswordInput label="Password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
              <p className="mt-1.5 text-[12px] text-muted">{strength.ok ? strength.message : "At least 8 characters, with letters and numbers."}</p>
            </div>
            <PasswordInput label="Confirm password" placeholder="Confirm password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} autoComplete="new-password" />
            {problem}
            {submit("Continue", "Continue")}
          </form>
          {switchTo("Already have an account?", "Sign in", "login")}
        </>
      )}

      {mode === "profile" && (
        <>
          <form onSubmit={handleCreate} className="space-y-4">
            <Field label="Username (@handle)" hint="Letters, numbers, dots, dashes and underscores.">
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[15px] text-muted">@</span>
                <input
                  autoFocus
                  value={username}
                  maxLength={40}
                  spellCheck={false}
                  onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s/g, ""))}
                  aria-label="Username"
                  className={`${inputClass} pl-9`}
                />
              </div>
            </Field>
            <Field label="Display name">
              <input value={displayName} maxLength={40} onChange={(e) => setDisplayName(e.target.value)} placeholder={username} aria-label="Display name" className={inputClass} />
            </Field>
            {problem}
            <div className="grid grid-cols-[110px_1fr] gap-2.5">
              <button type="button" onClick={() => setMode("register")} className={quietButton}>
                <ArrowLeft size={16} /> Back
              </button>
              {submit("Create account", "Creating…")}
            </div>
          </form>
          {switchTo("Already have an account?", "Sign in", "login")}
        </>
      )}

      {mode === "link" && link && (
        <>
          <form onSubmit={handleLink} className="space-y-4">
            <input type="email" value={link.email} readOnly hidden autoComplete="username" />
            <Field label="Vira password" hint={`Next time, you can sign in with ${linkName} or your password.`}>
              <PasswordInput autoFocus label="Vira password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
            </Field>
            {problem}
            {submit(`Link ${linkName} and sign in`, "Linking…")}
          </form>
          {switchTo(`Don't want to link ${linkName}?`, "Back to sign in", "login")}
        </>
      )}

      {mode === "forgot" && (
        <>
          <form onSubmit={handleForgot} className="space-y-2.5">
            {emailField}
            {problem}
            {submit("Send link", "Sending…")}
          </form>
          <p className="mt-5 text-[13.5px] leading-5 text-muted">If you use Google or Discord with this email, you can sign in with that instead.</p>
          {switchTo("Remembered it?", "Back to sign in", "login")}
        </>
      )}

      {mode === "sent" && (
        <>
          <div className="space-y-2.5">
            {inbox && (
              <button type="button" onClick={() => openInbox(inbox)} className="btn btn-accent h-[50px] w-full rounded-xl text-[15px] font-semibold">
                Open {inbox.name} <ExternalLink size={15} />
              </button>
            )}
            <button type="button" disabled={waiting || loading} onClick={() => void handleForgot()} className={`${quietButton} w-full tabular-nums`}>
              {loading ? "Sending…" : waiting ? `Send it again in ${wait}s` : "Send it again"}
            </button>
            {problem}
          </div>
          <p className="mt-3 text-[13px] text-muted">Can't find it? Look in your spam folder.</p>
          {switchTo("Changed your password?", "Sign in", "login")}
        </>
      )}

      {mode === "reset" && (
        <form onSubmit={handleReset} className="space-y-2.5">
          <input type="email" value={email} readOnly hidden autoComplete="username" />
          <div>
            <PasswordInput autoFocus label="New password" placeholder="New password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
            <p className="mt-1.5 text-[12px] text-muted">{strength.ok ? strength.message : "At least 8 characters, with letters and numbers."}</p>
          </div>
          <PasswordInput label="Confirm password" placeholder="Confirm password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} autoComplete="new-password" />
          {problem}
          {submit("Save password", "Saving…")}
        </form>
      )}

      {mode === "done" && resetUser && (
        <>
          <button type="button" onClick={() => finishAuth(resetUser)} className="btn btn-accent h-[50px] w-full rounded-xl text-[15px] font-semibold">
            Open Vira here
          </button>
          <p className="mt-5 text-[13.5px] leading-5 text-muted">Using the Windows app? Go back to it and sign in with your new password.</p>
        </>
      )}

      {mode === "expired" && (
        <>
          <button type="button" onClick={() => go("forgot")} className="btn btn-accent h-[50px] w-full rounded-xl text-[15px] font-semibold">
            Get a new link
          </button>
          {switchTo("Remembered it?", "Back to sign in", "login")}
        </>
      )}
    </AuthFrame>
  );
}
