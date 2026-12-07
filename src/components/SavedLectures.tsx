import { BookOpen, Download, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLang } from "@/lib/i18n";
import { downloadNotes, type SavedLecture } from "@/lib/saved";

export function SavedLectures({ lectures, onRemove }: { lectures: SavedLecture[]; onRemove: (id: string) => void }) {
  const { t, lang } = useLang();
  const label = { youtube: t("srcYoutube"), video: t("srcVideo"), text: t("srcText"), mic: t("srcMic") };

  return (
    <section aria-labelledby="saved-title" className="space-y-3">
      <h2 id="saved-title" className="flex items-center gap-2 font-display text-2xl">
        <BookOpen className="size-5 shrink-0 text-accent-strong" aria-hidden />
        {t("savedTitle")}
        {lectures.length > 0 && <span className="text-base text-muted-foreground">({lectures.length})</span>}
      </h2>
      {lectures.length === 0 ? (
        <p className="rounded-xl border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">{t("savedEmpty")}</p>
      ) : (
        <ul className="space-y-3">
          {lectures.map((l) => (
            <li key={l.id} className="rounded-xl border bg-card p-3 shadow-xs">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                <div className="min-w-0">
                  <h3 className="truncate font-semibold">{l.title}</h3>
                  <p className="text-xs text-muted-foreground">
                    {label[l.source]} ·{" "}
                    {new Date(l.createdAt).toLocaleString(lang === "hi" ? "hi-IN" : "en-IN", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="shrink-0 text-muted-foreground"
                  aria-label={`${t("remove")}: ${l.title}`}
                  onClick={() => onRemove(l.id)}
                >
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              </div>
              <details className="mt-2 text-sm">
                <summary className="cursor-pointer text-accent-strong">{t("readNotes")}</summary>
                <p lang="hi" className="mt-2 max-h-64 overflow-y-auto leading-relaxed whitespace-pre-wrap">
                  {l.hindi}
                </p>
              </details>
              <Button variant="secondary" className="mt-3 h-11 w-full" onClick={() => downloadNotes(l)}>
                <Download className="size-4" aria-hidden />
                {t("download")}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
