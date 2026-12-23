import { useState } from "react";
import { passwordStrength, savePassword } from "@/lib/auth";

/** Sets a password, or changes it, inside Account settings. */
export default function PasswordForm({ email, hasPassword, onSaved, onCancel }: { email: string; hasPassword: boolean; onSaved: () => void; onCancel: () => void }) {
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const strength = passwordStrength(password);
    if (hasPassword && !current) return setError("Enter your current password.");
    if (!strength.ok) return setError(strength.message);
    if (password !== again) return setError("The two passwords don't match.");
    setSaving(true);
    try {
      await savePassword(password, hasPassword ? current : undefined);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save your password. Try again.");
      setSaving(false);
    }
  };
  const field = (label: string, value: string, set: (v: string) => void, autoComplete: string, autoFocus = false) => (
    <label className="block">
      <span className="block mb-1.5 text-[12px] font-medium text-primary/80">{label}</span>
      <input type="password" value={value} maxLength={200} autoFocus={autoFocus} autoComplete={autoComplete} onChange={(e) => set(e.target.value)} className="field h-9" />
    </label>
  );

  return (
    <form onSubmit={save} className="max-w-[320px] pt-1 pb-4 space-y-3">
      <input type="email" value={email} readOnly hidden autoComplete="username" />
      {hasPassword && field("Current password", current, setCurrent, "current-password", true)}
      {field("New password", password, setPassword, "new-password", !hasPassword)}
      {field("New password again", again, setAgain, "new-password")}
      <p role={error ? "alert" : undefined} className={`text-[12px] ${error ? "text-danger" : "text-muted"}`}>
        {error ?? "At least 8 characters, with letters and numbers. Your other devices will be signed out."}
      </p>
      <div className="flex gap-2">
        <button type="submit" disabled={saving} className="btn btn-accent">
          {saving ? "Saving…" : "Save password"}
        </button>
        <button type="button" onClick={onCancel} className="btn">
          Cancel
        </button>
      </div>
    </form>
  );
}
