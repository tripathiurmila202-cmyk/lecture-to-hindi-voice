import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { Globe, Lock, LogOut, Trash2 } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { SavedLectures } from "@/components/SavedLectures";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useLang, type StringKey } from "@/lib/i18n";
import { language } from "@/lib/languages";
import { loadLectures, removeLecture, type SavedLecture } from "@/lib/saved";

export const Route = createFileRoute("/library")({
  head: () => ({
    meta: [
      { title: "My Library — VidyaVani" },
      { name: "description", content: "Your uploaded videos, Shorts and saved translations on VidyaVani." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: LibraryPage,
});

function LibraryPage() {
  const { t, lang } = useLang();
  const { user, loading, profile, refreshProfile, signOut } = useAuth();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [note, setNote] = useState<StringKey | null>(null);
  const [lectures, setLectures] = useState<SavedLecture[]>([]);
  const userId = user?.id;

  useEffect(() => setLectures(loadLectures()), []);
  useEffect(() => setName(profile?.name ?? ""), [profile?.name]);

  const items = useQuery({
    queryKey: ["library", userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("library_items")
        .select("id, kind, source, title, storage_path, target_lang, updated_at, is_public")
        .order("updated_at", { ascending: false });
      if (error) throw new Error(error.message);
      return data;
    },
  });

  if (loading) return null;
  if (!user || !userId) {
    return (
      <div className="min-h-screen bg-background">
        <main className="mx-auto w-full max-w-2xl space-y-5 px-4 pt-5 pb-16">
          <AppHeader />
          <p className="rounded-lg border px-3 py-4 text-sm">
            {t("libNeedSignIn")}{" "}
            <Link to="/auth" className="font-semibold underline">{t("signIn")}</Link>
          </p>
        </main>
      </div>
    );
  }

  const saveName = async () => {
    const { error } = await supabase.from("profiles").update({ display_name: name.trim().slice(0, 80) }).eq("id", userId);
    setNote(error ? "authFailed" : "profileSaved");
    await refreshProfile();
  };

  const changePhoto = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 2 * 1024 * 1024) return setNote("photoTooBig");
    const ext = file.name.toLowerCase().match(/\.([a-z0-9]{2,5})$/)?.[1] ?? "jpg";
    const path = `${userId}/${crypto.randomUUID()}.${ext}`;
    const up = await supabase.storage.from("avatars").upload(path, file, { contentType: file.type });
    if (up.error) return setNote("authFailed");
    const old = profile?.photoPath;
    const { error } = await supabase.from("profiles").update({ avatar_url: path }).eq("id", userId);
    if (!error && old && !old.startsWith("http")) await supabase.storage.from("avatars").remove([old]);
    setNote(error ? "authFailed" : "profileSaved");
    await refreshProfile();
  };

  const remove = async (id: string, storagePath: string | null) => {
    await supabase.from("library_items").delete().eq("id", id);
    if (storagePath) await supabase.storage.from("videos").remove([storagePath]);
    await queryClient.invalidateQueries({ queryKey: ["library", userId] });
  };

  const setVisibility = async (id: string, isPublic: boolean) => {
    await supabase.from("library_items").update({ is_public: isPublic }).eq("id", id);
    await queryClient.invalidateQueries({ queryKey: ["library", userId] });
    await queryClient.invalidateQueries({ queryKey: ["feed"] });
  };

  const list = (kind: "video" | "short") => {
    const rows = (items.data ?? []).filter((r) => r.kind === kind);
    if (items.isError) return <p role="alert" className="text-sm text-destructive">{t("libFailed")}</p>;
    if (!rows.length) {
      return (
        <p className="rounded-xl border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">
          {t(kind === "video" ? "libEmptyVideos" : "libEmptyShorts")}
        </p>
      );
    }
    return (
      <ul className="space-y-3">
        {rows.map((r) => (
          <li key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl border bg-card p-3 shadow-xs">
            <div className="min-w-0">
              <h3 className="truncate font-semibold">{r.title}</h3>
              <p className="text-xs text-muted-foreground">
                {language(r.target_lang).native} ·{" "}
                {new Date(r.updated_at).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", { dateStyle: "medium" })}
              </p>
              <Button
                variant="outline"
                size="sm"
                className="mt-2 h-8"
                aria-pressed={r.is_public}
                onClick={() => void setVisibility(r.id, !r.is_public)}
              >
                {r.is_public ? <Globe className="size-4" aria-hidden /> : <Lock className="size-4" aria-hidden />}
                {t(r.is_public ? "visPublic" : "visPrivate")}
              </Button>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button asChild size="sm">
                <Link to="/" search={{ item: r.id }}>{t("open")}</Link>
              </Button>
              <Button variant="ghost" size="icon" aria-label={`${t("remove")}: ${r.title}`} onClick={() => void remove(r.id, r.storage_path)}>
                <Trash2 className="size-4" aria-hidden />
              </Button>
            </div>
          </li>
        ))}
      </ul>
    );
  };

  return (
    <div className="min-h-screen bg-background">
      <main className="mx-auto w-full max-w-2xl space-y-5 px-4 pt-5 pb-16">
        <AppHeader />
        <h2 className="font-display text-2xl">{t("myLibrary")}</h2>

        <section aria-label={t("profile")} className="space-y-3 rounded-2xl border bg-card/60 p-4">
          <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
            <Avatar className="size-14 shrink-0">
              {profile?.photoUrl && <AvatarImage src={profile.photoUrl} alt="" />}
              <AvatarFallback>{(profile?.name || user.email || "?").charAt(0).toUpperCase()}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="truncate text-sm text-muted-foreground">{user.email}</p>
              <label className="cursor-pointer text-sm font-semibold text-accent-strong underline">
                {t("changePhoto")}
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => void changePhoto(e.target.files?.[0])} />
              </label>
            </div>
          </div>
          <form
            className="grid grid-cols-[minmax(0,1fr)_auto] gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void saveName();
            }}
          >
            <Input aria-label={t("yourName")} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} className="h-10 min-w-0" />
            <Button type="submit" className="h-10 shrink-0">{t("save")}</Button>
          </form>
          {note && <p role="status" className="text-sm">{t(note)}</p>}
          <Button variant="outline" size="sm" onClick={() => void signOut()}>
            <LogOut className="size-4" aria-hidden />
            {t("signOut")}
          </Button>
        </section>

        <Tabs defaultValue="video" className="space-y-3">
          <TabsList className="grid h-auto w-full grid-cols-3">
            <TabsTrigger value="video" className="h-auto py-2 text-xs whitespace-normal sm:text-sm">{t("tabVideos")}</TabsTrigger>
            <TabsTrigger value="short" className="h-auto py-2 text-xs whitespace-normal sm:text-sm">{t("tabShorts")}</TabsTrigger>
            <TabsTrigger value="saved" className="h-auto py-2 text-xs whitespace-normal sm:text-sm">{t("tabSavedTr")}</TabsTrigger>
          </TabsList>
          <TabsContent value="video" className="mt-0">{list("video")}</TabsContent>
          <TabsContent value="short" className="mt-0">{list("short")}</TabsContent>
          <TabsContent value="saved" className="mt-0">
            <SavedLectures lectures={lectures} onRemove={(id) => setLectures(removeLecture(id))} />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
