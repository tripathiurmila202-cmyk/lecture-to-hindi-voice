import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { FileText, Mic } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { MicLecture } from "@/components/MicLecture";
import { SavedLectures } from "@/components/SavedLectures";
import { TextLecture } from "@/components/TextLecture";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLang } from "@/lib/i18n";
import { loadLectures, removeLecture, upsertLecture, type SavedLecture } from "@/lib/saved";

const TITLE = "More tools — VidyaVani";
const DESCRIPTION = "Paste lecture text or listen with the live mic to hear it in Hindi, and download your saved Hindi notes.";

export const Route = createFileRoute("/tools")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
    ],
  }),
  component: ToolsPage,
});

function ToolsPage() {
  const { t } = useLang();
  const [lectures, setLectures] = useState<SavedLecture[]>([]);
  const [full, setFull] = useState(false);

  useEffect(() => setLectures(loadLectures()), []);

  const save = useCallback((lecture: SavedLecture) => {
    const list = upsertLecture(lecture);
    if (list) setLectures(list);
    setFull(list === null);
  }, []);

  const tabs = [
    { value: "text", label: t("tabText"), Icon: FileText },
    { value: "mic", label: t("tabMic"), Icon: Mic },
  ] as const;

  return (
    <div className="min-h-screen bg-background">
      <main className="mx-auto w-full max-w-2xl space-y-5 px-4 pt-5 pb-16">
        <AppHeader />
        <h2 className="font-display text-2xl">{t("moreTools")}</h2>

        <Tabs defaultValue="text" className="space-y-3">
          <TabsList className="grid h-auto w-full grid-cols-2 gap-1 p-1">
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
