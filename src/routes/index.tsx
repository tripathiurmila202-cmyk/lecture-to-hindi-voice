import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { FileText, Mic, Youtube } from "lucide-react";
import { ApiKeyBar } from "@/components/ApiKeyBar";
import { MicLecture } from "@/components/MicLecture";
import { SavedLectures } from "@/components/SavedLectures";
import { TextLecture } from "@/components/TextLecture";
import { AppHeader } from "@/components/AppHeader";
import { Studio, type StudioPreset } from "@/components/Studio";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLang } from "@/lib/i18n";
import { loadLectures, removeLecture, upsertLecture, type SavedLecture } from "@/lib/saved";
import { hasHindiVoice, speechSupported } from "@/lib/speech";

const TITLE = "VidyaVani — English & Japanese lectures in Hindi voice";
const DESCRIPTION =
  "VidyaVani plays any English or Japanese lecture in clear Hindi voice, free for students: YouTube links, pasted text or live audio, with Hindi notes to download.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  validateSearch: (s: Record<string, unknown>): { item?: string } =>
    typeof s["item"] === "string" ? { item: s["item"] } : {},
  component: Home,
});

function Home() {
  const { t } = useLang();
  const { item } = Route.useSearch();
  const { user } = useAuth();
  const [preset, setPreset] = useState<StudioPreset | null>(null);
  const [lectures, setLectures] = useState<SavedLecture[]>([]);
  const [full, setFull] = useState(false);
  const [voiceMissing, setVoiceMissing] = useState(false);

  useEffect(() => {
    setLectures(loadLectures());
    if (!speechSupported()) return;
    // Voices load a moment after the page; check again once they arrive.
    const check = () => setVoiceMissing(window.speechSynthesis.getVoices().length > 0 && !hasHindiVoice());
    check();
    window.speechSynthesis.addEventListener("voiceschanged", check);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", check);
  }, []);

  // Opening an item from My Library fills the studio with it.
  useEffect(() => {
    if (!item || !user) return;
    let off = false;
    void supabase
      .from("library_items")
      .select("kind, source, url, storage_path, title, target_lang")
      .eq("id", item)
      .maybeSingle()
      .then(({ data }) => {
        if (off || !data) return;
        setPreset({
          kind: data.kind === "short" ? "short" : "video",
          source: data.source === "upload" ? "upload" : data.source === "link" ? "link" : "youtube",
          url: data.url,
          storagePath: data.storage_path,
          title: data.title,
          lang: data.target_lang,
        });
      });
    return () => {
      off = true;
    };
  }, [item, user]);

  const save = useCallback((lecture: SavedLecture) => {
    const list = upsertLecture(lecture);
    if (list) setLectures(list);
    setFull(list === null);
  }, []);

  const tabs = [
    { value: "youtube", label: t("tabStudio"), Icon: Youtube },
    { value: "text", label: t("tabText"), Icon: FileText },
    { value: "mic", label: t("tabMic"), Icon: Mic },
  ] as const;

  return (
    <div className="min-h-screen bg-background">
      <main className="mx-auto w-full max-w-2xl space-y-5 px-4 pt-5 pb-16">
        <AppHeader />

        <ApiKeyBar />

        {voiceMissing && (
          <p className="rounded-lg border border-accent bg-accent/20 px-3 py-2 text-sm">{t("noVoice")}</p>
        )}

        <Tabs defaultValue="youtube" className="space-y-3">
          <TabsList className="grid h-auto w-full grid-cols-3 gap-1 p-1">
            {tabs.map(({ value, label, Icon }) => (
              <TabsTrigger
                key={value}
                value={value}
                className="flex h-auto min-w-0 flex-col gap-1 px-1 py-2 text-xs leading-tight whitespace-normal sm:text-sm"
              >
                <Icon className="size-4 shrink-0" aria-hidden />
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
          <div className="rounded-2xl border bg-card/60 p-3 sm:p-4">
            <TabsContent value="youtube" className="mt-0">
              <Studio onSave={save} preset={preset} />
            </TabsContent>
            <TabsContent value="text" className="mt-0">
              <TextLecture onSave={save} />
            </TabsContent>
            <TabsContent value="mic" className="mt-0">
              <MicLecture onSave={save} />
            </TabsContent>
          </div>
        </Tabs>

        {full && (
          <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {t("storageFull")}
          </p>
        )}

        <SavedLectures lectures={lectures} onRemove={(id) => setLectures(removeLecture(id))} />
      </main>
    </div>
  );
}
