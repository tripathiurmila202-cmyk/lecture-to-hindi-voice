import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { lovable } from "@/integrations/lovable/index";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useLang, type StringKey } from "@/lib/i18n";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — VidyaVani" },
      { name: "description", content: "Sign in to VidyaVani to upload videos and keep your library." },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const { t } = useLang();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [view, setView] = useState<"in" | "up" | "forgot">("in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<StringKey | null>(null);
  const [info, setInfo] = useState<StringKey | null>(null);

  useEffect(() => {
    if (user) void navigate({ to: "/library" });
  }, [user, navigate]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (view !== "forgot" && password.length < 8) return setError("passwordShort");
    setBusy(true);
    try {
      if (view === "forgot") {
        await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });
        setInfo("resetSent");
      } else if (view === "in") {
        const { error: err } = await supabase.auth.signInWithPassword({ email, password });
        if (err) setError("authError");
      } else {
        const { data, error: err } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin, data: { full_name: name.trim() } },
        });
        if (err) setError("authFailed");
        else if (!data.session) setInfo("checkEmail");
      }
    } catch {
      setError("authFailed");
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    setError(null);
    const result = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin });
    if (result.error) setError("authFailed");
  };

  return (
    <div className="min-h-screen bg-background">
      <main className="mx-auto w-full max-w-md space-y-5 px-4 pt-5 pb-16">
        <AppHeader />
        <p className="text-sm text-muted-foreground">{t("authIntro")}</p>

        {view !== "forgot" && (
          <>
            <button
              type="button"
              onClick={() => void google()}
              className="flex h-11 w-full items-center justify-center gap-[10px] rounded-md border border-[#747775] bg-white px-3 text-sm font-medium text-[#1F1F1F]"
            >
              <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="18" height="18">
                <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
                <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
                <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
              </svg>
              {t("continueGoogle")}
            </button>
            <p className="text-center text-xs text-muted-foreground">{t("or")}</p>
          </>
        )}

        <form className="space-y-3 rounded-2xl border bg-card/60 p-4" onSubmit={(e) => void submit(e)}>
          {view !== "forgot" && (
            <div className="grid grid-cols-2 gap-2">
              {(["in", "up"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={view === v}
                  onClick={() => setView(v)}
                  className={`rounded-lg border px-2 py-2 text-sm font-medium ${
                    view === v ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground"
                  }`}
                >
                  {t(v === "in" ? "signIn" : "signUp")}
                </button>
              ))}
            </div>
          )}
          {view === "up" && (
            <div className="space-y-1">
              <label htmlFor="auth-name" className="text-sm font-semibold">{t("yourName")}</label>
              <Input id="auth-name" value={name} maxLength={80} autoComplete="name" onChange={(e) => setName(e.target.value)} className="h-11" />
            </div>
          )}
          <div className="space-y-1">
            <label htmlFor="auth-email" className="text-sm font-semibold">{t("email")}</label>
            <Input id="auth-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="h-11" />
          </div>
          {view !== "forgot" && (
            <div className="space-y-1">
              <label htmlFor="auth-password" className="text-sm font-semibold">{t("password")}</label>
              <Input
                id="auth-password"
                type="password"
                required
                autoComplete={view === "in" ? "current-password" : "new-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-11"
              />
            </div>
          )}
          {error && <p role="alert" className="text-sm text-destructive">{t(error)}</p>}
          {info && <p role="status" className="text-sm text-success">{t(info)}</p>}
          <Button type="submit" size="lg" className="h-12 w-full text-base" disabled={busy}>
            {busy && <Loader2 className="size-5 animate-spin" aria-hidden />}
            {t(view === "forgot" ? "sendReset" : view === "in" ? "signIn" : "signUp")}
          </Button>
          <button type="button" className="text-sm text-accent-strong underline" onClick={() => setView(view === "forgot" ? "in" : "forgot")}>
            {t(view === "forgot" ? "signIn" : "forgot")}
          </button>
        </form>
      </main>
    </div>
  );
}
