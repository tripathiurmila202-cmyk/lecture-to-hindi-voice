import { Link } from "@tanstack/react-router";
import { LibraryBig, LogIn } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAuth } from "@/lib/auth";
import { SettingsPanel } from "@/components/SettingsPanel";
import { useLang } from "@/lib/i18n";

export function AppHeader() {
  const { t, lang, setLang } = useLang();
  const { user, loading, profile } = useAuth();
  const initial = (profile?.name || user?.email || "?").trim().charAt(0).toUpperCase();

  return (
    <header className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 border-b-2 border-accent pb-4">
      <div className="min-w-0">
        <h1 className="font-display text-4xl leading-tight">
          <Link to="/">
            VidyaVani <span lang="hi" className="text-accent-strong">विद्यावाणी</span>
          </Link>
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("tagline")}</p>
        <p className="mt-1 text-xs font-medium text-success">{t("free")}</p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-2">
        <div role="group" aria-label="Language / भाषा" className="flex overflow-hidden rounded-full border bg-card text-sm">
          {(["en", "hi"] as const).map((code) => (
            <button
              key={code}
              type="button"
              aria-pressed={lang === code}
              onClick={() => setLang(code)}
              className={`px-3 py-1.5 font-medium transition-colors ${
                lang === code ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {code === "en" ? "English" : "हिंदी"}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <SettingsPanel />
        {!loading &&
          (user ? (
            <Link
              to="/library"
              className="flex items-center gap-2 rounded-full border bg-card py-1 pr-3 pl-1 text-sm font-medium hover:bg-muted"
            >
              <Avatar className="size-7">
                {profile?.photoUrl && <AvatarImage src={profile.photoUrl} alt="" />}
                <AvatarFallback className="text-xs">{initial}</AvatarFallback>
              </Avatar>
              <LibraryBig className="size-4 shrink-0 text-accent-strong" aria-hidden />
              {t("myLibrary")}
            </Link>
          ) : (
            <Link
              to="/auth"
              className="flex items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-sm font-medium hover:bg-muted"
            >
              <LogIn className="size-4 shrink-0 text-accent-strong" aria-hidden />
              {t("signIn")}
            </Link>
          ))}
        </div>
      </div>
    </header>
  );
}
