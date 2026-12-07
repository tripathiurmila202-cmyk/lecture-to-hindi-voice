import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AppHeader } from "@/components/AppHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useLang, type StringKey } from "@/lib/i18n";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "New password — VidyaVani" },
      { name: "description", content: "Set a new password for your VidyaVani account." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPage,
});

function ResetPage() {
  const { t } = useLang();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [fromLink, setFromLink] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<StringKey | null>(null);

  useEffect(() => {
    if (window.location.hash.includes("type=recovery")) setFromLink(true);
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setFromLink(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < 8) return setError("passwordShort");
    const { error: err } = await supabase.auth.updateUser({ password });
    if (err) return setError("authFailed");
    void navigate({ to: "/library" });
  };

  return (
    <div className="min-h-screen bg-background">
      <main className="mx-auto w-full max-w-md space-y-5 px-4 pt-5 pb-16">
        <AppHeader />
        {fromLink || user ? (
          <form className="space-y-3 rounded-2xl border bg-card/60 p-4" onSubmit={(e) => void submit(e)}>
            <label htmlFor="new-password" className="text-sm font-semibold">{t("newPassword")}</label>
            <Input id="new-password" type="password" required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className="h-11" />
            {error && <p role="alert" className="text-sm text-destructive">{t(error)}</p>}
            <Button type="submit" size="lg" className="h-12 w-full text-base">{t("setPassword")}</Button>
          </form>
        ) : (
          <p className="rounded-lg border px-3 py-4 text-sm">{t("resetNeedLink")}</p>
        )}
      </main>
    </div>
  );
}
