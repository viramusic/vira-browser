import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Eye, EyeOff } from "lucide-react";
import HalftoneArt from "@/components/HalftoneArt";
import WindowControls from "@/components/WindowControls";
import { ViraMark } from "@/components/Icons";
import { saveProfile } from "@/lib/profile";
import { isTauri } from "@/lib/utils";
import { apiLogin, apiRegister, cancelOAuth, consumeOAuthCallback, isValidEmail, linkOAuth, LinkRequiredError, passwordStrength, signInWithOAuth, type AuthUser, type OAuthLink } from "@/lib/auth";

type AuthMode = "login" | "register" | "profile" | "forgot" | "link";
interface Props {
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

const inputClass = "field h-11 rounded-xl px-3.5 text-[14px] bg-[color:var(--bg-elevated-2)]";

function Field({ label, action, hint, children }: { label: string; action?: React.ReactNode; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <span className="text-[13px] font-medium text-primary/80">{label}</span>
        {action}
      </div>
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
      <button type="button" onClick={() => setVisible((v) => !v)} aria-label={visible ? "Hide password" : "Show password"} className="icon-btn absolute right-1.5 top-1.5">
        {visible ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
}

const COPY: Record<AuthMode, { title: string; sub: string }> = {
  login: { title: "Welcome back", sub: "Sign in and pick up where you left off." },
  register: { title: "Create your account", sub: "Your playlists and history follow your account." },
  profile: { title: "Set up your profile", sub: "Choose your handle and display name." },
  forgot: { title: "Reset your password", sub: "Password reset by email isn't set up for Vira yet." },
  link: { title: "Account already exists", sub: "" }, // the text depends on the email and provider
};

export default function AuthView({ onAuthenticated }: Props) {
  const initialMode: AuthMode = typeof window !== "undefined" && window.location.pathname === "/register" ? "register" : "login";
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

  const strength = useMemo(() => passwordStrength(password), [password]);

  useEffect(() => {
    setError(null);
    setLoading(false);
    setOauthLoading(null);
    if (typeof window !== "undefined" && !window.location.search.includes("window=")) {
      const path = mode === "register" ? "/register" : "/login";
      // Keep the query and hash: a Google or Discord sign-in returns its token there.
      if (window.location.pathname !== path) window.history.replaceState({}, "", path + window.location.search + window.location.hash);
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
    <button type="submit" disabled={loading || oauthBusy} className="btn btn-accent h-11 w-full rounded-xl text-[14px]">
      {loading ? busy : label}
    </button>
  );
  const problem = error && (
    <p role="alert" className="text-[13px] text-danger">
      {error}
    </p>
  );
  const emailField = (
    <Field label="Email">
      <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" autoComplete="email" spellCheck={false} aria-label="Email" className={inputClass} />
    </Field>
  );
  const oauth = (
    <>
      <div className="grid grid-cols-2 gap-2.5">
        {(["google", "discord"] as const).map((p) => (
          <button key={p} type="button" disabled={oauthBusy} onClick={() => void handleOAuth(p)} className="btn h-11 rounded-xl text-[14px] bg-transparent border border-[color:var(--border-subtle)] hover:bg-hover">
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
      <div className="flex items-center gap-3 my-5 text-[12px] text-muted">
        <span className="h-px flex-1 bg-[color:var(--border-subtle)]" /> or with email <span className="h-px flex-1 bg-[color:var(--border-subtle)]" />
      </div>
    </>
  );
  const switchTo = (question: string, label: string, next: AuthMode) => (
    <p className="mt-4 text-center text-[13px] text-muted">
      {question}{" "}
      <button type="button" onClick={() => go(next)} className="font-medium text-primary hover:underline">
        {label}
      </button>
    </p>
  );

  return (
    <div className="relative h-full w-full bg-app text-primary overflow-hidden">
      <HalftoneArt className="absolute left-0 top-0 h-full w-1/2 text-primary opacity-30 max-lg:hidden" />
      <div className="absolute top-0 inset-x-0 h-12 z-20 flex items-start pt-1 pr-1">
        <ViraMark size={34} className="absolute left-6 top-6" />
        <div data-tauri-drag-region className="drag-region flex-1 h-full" />
        <WindowControls />
      </div>

      <div className="relative h-full lg:ml-[50%] overflow-y-auto flex">
        <div key={mode} className="m-auto w-full max-w-[408px] px-6 py-16 animate-fade-in">
          <h1 className="text-[24px] font-bold tracking-[-0.035em]">{COPY[mode].title}</h1>
          <p className="mt-1.5 mb-6 text-[14px] text-muted">
            {mode === "link" && link ? (
              <>
                <span className="text-primary font-medium break-all">{link.email}</span> is already used by a Vira account. Enter your Vira password to link {linkName} to it.
              </>
            ) : (
              COPY[mode].sub
            )}
          </p>

          {mode === "login" && (
            <>
              {oauth}
              <form onSubmit={handleLogin} className="space-y-4">
                {emailField}
                <Field
                  label="Password"
                  action={
                    <button type="button" onClick={() => go("forgot")} className="text-[13px] text-muted hover:text-primary">
                      Forgot password?
                    </button>
                  }
                >
                  <PasswordInput label="Password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
                </Field>
                {problem}
                {submit("Sign in", "Signing in…")}
              </form>
              {switchTo("New to Vira?", "Create account", "register")}
            </>
          )}

          {mode === "register" && (
            <>
              {oauth}
              <form onSubmit={handleCredentials} className="space-y-4">
                {emailField}
                <Field label="Password" hint={password ? strength.message : "At least 8 characters, with letters and numbers."}>
                  <PasswordInput label="Password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
                </Field>
                <Field label="Confirm password">
                  <PasswordInput label="Confirm password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} autoComplete="new-password" />
                </Field>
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
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[14px] text-muted">@</span>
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
                  <button type="button" onClick={() => setMode("register")} className="btn h-11 rounded-xl text-[14px] bg-transparent border border-[color:var(--border-subtle)] hover:bg-hover">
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
              <p className="text-[14px] leading-6">If you linked Google or Discord to the same email, you can sign in with that instead.</p>
              <button type="button" onClick={() => go("login")} className="btn h-11 w-full rounded-xl mt-5 text-[14px]">
                <ArrowLeft size={16} /> Back to sign in
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
