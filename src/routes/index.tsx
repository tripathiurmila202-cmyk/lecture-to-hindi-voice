import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { FileText, Mic, Youtube } from "lucide-react";
import { ApiKeyBar } from "@/components/ApiKeyBar";
import { MicLecture } from "@/components/MicLecture";
import { SavedLectures } from "@/components/SavedLectures";
import { TextLecture } from "@/components/TextLecture";
import { YoutubeLecture } from "@/components/YoutubeLecture";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LangProvider, useLang } from "@/lib/i18n";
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
  component: Index,
});

function Index() {
  return (
    <LangProvider>
      <Home />
    </LangProvider>
  );
}

function Home() {
  const { t, lang, setLang } = useLang();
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

  const save = useCallback((lecture: SavedLecture) => {
    const list = upsertLecture(lecture);
    if (list) setLectures(list);
    setFull(list === null);
  }, []);

  const tabs = [
    { value: "youtube", label: t("tabYoutube"), Icon: Youtube },
    { value: "text", label: t("tabText"), Icon: FileText },
    { value: "mic", label: t("tabMic"), Icon: Mic },
  ] as const;

  return (
    <div className="min-h-screen bg-background">
      <main className="mx-auto w-full max-w-2xl space-y-5 px-4 pt-5 pb-16">
        <header className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 border-b-2 border-accent pb-4">
          <div className="min-w-0">
            <h1 className="font-display text-4xl leading-tight">
              VidyaVani <span lang="hi" className="text-accent-strong">विद्यावाणी</span>
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">{t("tagline")}</p>
            <p className="mt-1 text-xs font-medium text-success">{t("free")}</p>
          </div>
          <div role="group" aria-label="Language / भाषा" className="flex shrink-0 overflow-hidden rounded-full border bg-card text-sm">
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
        </header>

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
              <YoutubeLecture onSave={save} />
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
