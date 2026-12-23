import { API_ORIGIN, isTauri } from "@/lib/utils";
import { invokeTauri } from "@/lib/tauri";

export type AuthUser = {
    id?: string;
    email: string;
    name: string;
    provider: "email" | "google" | "discord";
    signedInAt: string;
    /** False until they open the link we emailed. Missing means an older sign-in, which is fine. */
    emailVerified?: boolean;
    /** False for people who only sign in with Google or Discord. */
    hasPassword?: boolean;
};

export type Inbox = { name: string; url: string };

type StoredSession = {
    token: string;
    user: AuthUser;
    expiresAt?: string | null;
};

const API_BASE = `${API_ORIGIN}/api/v1`;
const WEB_SESSION_KEY = "vira_web_session_v1";
let memorySession: StoredSession | null = null;

function readWebSession(): StoredSession | null {
    try {
        const raw = localStorage.getItem(WEB_SESSION_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as StoredSession;
        if (parsed?.token && parsed?.user?.email)
            return { ...parsed, user: normalizeUser(parsed.user) };
    } catch {}
    return null;
}

function writeWebSession(session: StoredSession | null) {
    try {
        if (!session) localStorage.removeItem(WEB_SESSION_KEY);
        else localStorage.setItem(WEB_SESSION_KEY, JSON.stringify(session));
    } catch {}
}

export async function getSession(): Promise<StoredSession | null> {
    if (isTauri()) {
        try {
            const raw = await invokeTauri<any>("get_auth_session");
            if (raw?.token && raw?.user?.email) {
                memorySession = {
                    token: raw.token,
                    user: normalizeUser(raw.user),
                    expiresAt: raw.expiresAt ?? null,
                };
                return memorySession;
            }
        } catch {}
        return null;
    }
    if (!memorySession) memorySession = readWebSession();
    return memorySession;
}

export async function getSessionUser(): Promise<AuthUser | null> {
    const s = await getSession();
    return s?.user ?? null;
}

export async function setSession(session: StoredSession): Promise<void> {
    memorySession = session;
    if (isTauri()) {
        try {
            await invokeTauri("set_auth_session", {
                session: {
                    token: session.token,
                    user: session.user,
                    expiresAt: session.expiresAt ?? null,
                },
            });
            return;
        } catch {}
    }
    writeWebSession(session);
}

export async function clearSession(): Promise<void> {
    const token = memorySession?.token;
    memorySession = null;
    if (isTauri()) {
        try {
            await invokeTauri("clear_auth_session");
        } catch {}
    } else {
        writeWebSession(null);
    }
    if (token) {
        try {
            await fetch(`${API_BASE}/auth/logout`, {
                method: "POST",
                headers: { Authorization: `Bearer ${token}` },
            });
        } catch {}
    }
}

function normalizeUser(u: any): AuthUser {
    return {
        id: u.id,
        email: u.email,
        name:
            u.username ||
            u.name ||
            (u.email ? String(u.email).split("@")[0] : "User"),
        provider:
            u.provider === "google" || u.provider === "discord"
                ? u.provider
                : "email",
        signedInAt: u.signedInAt || new Date().toISOString(),
        emailVerified: u.emailVerified,
        hasPassword: u.hasPassword,
    };
}

export async function apiRegister(
    email: string,
    password: string,
    username?: string,
): Promise<StoredSession> {
    const res = await fetch(`${API_BASE}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            email,
            password,
            verify: true,
            ...(username ? { username } : {}),
        }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json?.error?.message || "Registration failed");
    const session = {
        token: json.token,
        user: normalizeUser(json.user),
        expiresAt: json.expiresAt ?? null,
    };
    await setSession(session);
    return session;
}

export async function apiLogin(
    email: string,
    password: string,
): Promise<StoredSession> {
    const res = await fetch(`${API_BASE}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, verify: true }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json?.error?.message || "Login failed");
    const session = {
        token: json.token,
        user: normalizeUser(json.user),
        expiresAt: json.expiresAt ?? null,
    };
    await setSession(session);
    return session;
}

async function withSession(path: string, method = "GET", body?: unknown) {
    const token = (await getSession())?.token;
    const res = await fetch(`${API_BASE}${path}`, {
        method,
        headers: {
            Authorization: `Bearer ${token}`,
            ...(body ? { "Content-Type": "application/json" } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { res, json: (await res.json().catch(() => ({}))) as any };
}

/** The account as the server has it now. Null when this sign-in no longer works; throws when offline. */
export async function refreshUser(): Promise<AuthUser | null> {
    const session = await getSession();
    if (!session) return null;
    const { res, json } = await withSession("/auth/me");
    if (res.status === 401) return null;
    if (!res.ok || !json.user) throw new Error("Couldn't load your account.");
    const user = {
        ...normalizeUser(json.user),
        signedInAt: session.user.signedInAt,
    };
    // Signed out or switched account meanwhile: leave that alone.
    if ((await getSession())?.token === session.token)
        await setSession({ ...session, user });
    return user;
}

export async function resendVerification(): Promise<
    | { ok: true; wait?: undefined }
    | { ok: false; message: string; wait?: number }
> {
    try {
        const { res, json } = await withSession("/auth/verify/resend", "POST");
        return res.ok
            ? { ok: true }
            : {
                  ok: false,
                  message:
                      json?.error?.message ||
                      "The email couldn't be sent. Try again in a moment.",
                  wait: json?.wait,
              };
    } catch {
        return {
            ok: false,
            message:
                "Vira can't be reached. Check your connection and try again.",
        };
    }
}

/** Where this person reads their email, if it's somewhere we know. */
export async function findInbox(): Promise<Inbox | null> {
    return withSession("/auth/inbox").then(
        ({ json }) => json?.inbox ?? null,
        () => null,
    );
}

export function openInbox(inbox: Inbox): void {
    if (isTauri())
        void invokeTauri("open_inbox", { url: inbox.url }).catch(() => {});
    else window.open(inbox.url, "_blank", "noopener");
}

export async function savePassword(
    password: string,
    current?: string,
): Promise<void> {
    const { res, json } = await withSession("/me/password", "PUT", {
        password,
        ...(current ? { current } : {}),
    });
    if (!res.ok)
        throw new Error(
            json?.error?.message || "Couldn't save your password. Try again.",
        );
}

export type OAuthLink = {
    token: string;
    email: string;
    provider: "google" | "discord";
};

/** The email already has a password account: ask for that password, then call linkOAuth. */
export class LinkRequiredError extends Error {
    constructor(public link: OAuthLink) {
        super("This email already has a Vira account.");
    }
}

/** Connect Google or Discord to the existing account and sign in. */
export async function linkOAuth(
    linkToken: string,
    password: string,
): Promise<AuthUser> {
    const res = await fetch(`${API_BASE}/auth/oauth/link`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ linkToken, password }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok)
        throw new Error(
            json?.error?.message || "Couldn't link your account. Try again.",
        );
    const user = normalizeUser(json.user);
    await setSession({
        token: json.token,
        user,
        expiresAt: json.expiresAt ?? null,
    });
    return user;
}

async function oauthUrl(
    provider: "google" | "discord",
    redirect: string,
): Promise<string> {
    const res = await fetch(
        `${API_BASE}/auth/oauth/${provider}/start?verify=1&redirect=${encodeURIComponent(redirect)}`,
    );
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.url)
        throw new Error(json?.error?.message || "OAuth is not available");
    return json.url as string;
}

/**
 * Sign in with Google or Discord. The desktop app uses the user's own browser and returns the user,
 * or null if they cancelled. On the web this leaves the page, and consumeOAuthCallback finishes the job.
 */
export async function signInWithOAuth(
    provider: "google" | "discord",
): Promise<AuthUser | null> {
    if (!isTauri()) {
        window.location.href = await oauthUrl(provider, window.location.origin);
        return null;
    }
    const nonce = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) =>
        b.toString(16).padStart(2, "0"),
    ).join("");
    try {
        const redirect = await invokeTauri<string>("oauth_listen", { nonce });
        const code = await invokeTauri<string>("oauth_wait", {
            url: await oauthUrl(provider, redirect),
        });
        const res = await fetch(`${API_BASE}/auth/oauth/exchange`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ code }),
        });
        const json = await res.json().catch(() => ({}));
        if (res.ok && json.link) throw new LinkRequiredError(json.link);
        if (!res.ok || !json.token)
            throw new Error(json?.error?.message || "Sign-in failed");
        return await startSession(json.token);
    } catch (e) {
        if (e instanceof LinkRequiredError) throw e;
        const message = e instanceof Error ? e.message : String(e);
        if (message === "cancelled" || message === "access_denied") return null;
        throw new Error(message);
    }
}

export async function cancelOAuth(): Promise<void> {
    if (isTauri()) await invokeTauri("oauth_cancel").catch(() => {});
}

let oauthCallback: Promise<AuthUser | null> | null = null;

/** Finishes a Google or Discord sign-in. Safe to call twice: React StrictMode does in development. */
export function consumeOAuthCallback(): Promise<AuthUser | null> {
    if (!oauthCallback) {
        oauthCallback = readOAuthCallback();
        const done = () => window.setTimeout(() => (oauthCallback = null), 0);
        oauthCallback.then(done, done);
    }
    return oauthCallback;
}

async function readOAuthCallback(): Promise<AuthUser | null> {
    const hash = window.location.hash.startsWith("#")
        ? window.location.hash.slice(1)
        : "";
    const params = new URLSearchParams(hash);
    const token = params.get("oauth_token");
    const err = new URLSearchParams(window.location.search).get("oauth_error");
    if (err) {
        // clean URL
        window.history.replaceState({}, document.title, "/");
        throw new Error(err);
    }
    const linkToken = params.get("oauth_link");
    if (linkToken) {
        window.history.replaceState({}, document.title, "/");
        const provider =
            params.get("oauth_provider") === "discord" ? "discord" : "google";
        throw new LinkRequiredError({
            token: linkToken,
            email: params.get("oauth_email") || "",
            provider,
        });
    }
    if (!token) return null;
    window.history.replaceState({}, document.title, "/");
    return startSession(token);
}

async function startSession(token: string): Promise<AuthUser> {
    // Load the user before storing the session: a stored session without an email is ignored.
    const res = await fetch(`${API_BASE}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.user)
        throw new Error(json?.error?.message || "Sign-in failed");
    const user = normalizeUser(json.user);
    await setSession({ token, user, expiresAt: null });
    return user;
}

export function isValidEmail(email: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function passwordStrength(password: string): {
    ok: boolean;
    message: string;
} {
    if (password.length < 8)
        return {
            ok: false,
            message: "Password must be at least 8 characters.",
        };
    if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
        return {
            ok: false,
            message: "Use both letters and numbers for a stronger password.",
        };
    }
    return { ok: true, message: "Password strength looks good." };
}

/** The reset link was used already, or is too old. */
export class LinkExpiredError extends Error {}

async function post(path: string, body: unknown): Promise<any> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => {
    throw new Error("Vira can't be reached. Check your connection and try again.");
  });
  const json = await res.json().catch(() => ({}));
  if (res.ok) return json;
  const message = json?.error?.message || "Something went wrong. Try again.";
  throw json?.error?.code === "LINK_EXPIRED" ? new LinkExpiredError(message) : new Error(message);
}

/** Emails a link for choosing a new password. Returns where they read that email, if we know. */
export const requestPasswordReset = (email: string): Promise<Inbox | null> => post("/auth/forgot", { email }).then((r) => r.inbox ?? null);

/** The token from a link in the reset email. Those open in the browser. */
export function resetTokenFromAddress(): string | null {
  if (isTauri() || window.location.pathname !== "/reset") return null;
  return new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "";
}

/** Whose password the link is for. Throws when the link doesn't work any more. */
export const checkResetToken = (token: string): Promise<string> => post("/auth/reset/check", { token }).then((r) => r.email);

export async function resetPassword(token: string, password: string): Promise<AuthUser> {
  const json = await post("/auth/reset", { token, password });
  const user = normalizeUser(json.user);
  await setSession({ token: json.token, user, expiresAt: json.expiresAt ?? null });
  return user;
}
