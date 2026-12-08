import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Film, Play } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import type { FeedItem } from "@/lib/feed";
import { getPublicFeed } from "@/lib/feed.functions";
import { useLang } from "@/lib/i18n";
import { language } from "@/lib/languages";

const KINDS = [
  { value: "all", label: "exploreAll" },
  { value: "video", label: "tabVideos" },
  { value: "short", label: "tabShorts" },
] as const;

/** The public gallery: videos and Shorts their creators chose to share with everyone. */
export function Explore({ q, onPick }: { q: string; onPick: (item: FeedItem) => void }) {
  const { t } = useLang();
  const feed = useServerFn(getPublicFeed);
  const [kind, setKind] = useState<(typeof KINDS)[number]["value"]>("all");
  const query = useQuery({
    queryKey: ["feed", q],
    queryFn: () => feed({ data: { q } }),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
  const items = (query.data ?? []).filter((i) => kind === "all" || i.kind === kind);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
        <h2 className="font-display text-2xl leading-tight">{t("exploreTitle")}</h2>
        <div role="group" className="flex shrink-0 overflow-hidden rounded-full border bg-card text-xs">
          {KINDS.map((k) => (
            <button
              key={k.value}
              type="button"
              aria-pressed={kind === k.value}
              onClick={() => setKind(k.value)}
              className={`px-2.5 py-1.5 font-medium transition-colors ${
                kind === k.value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {t(k.label)}
            </button>
          ))}
        </div>
      </div>

      {query.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {t("exploreFailed")}
        </p>
      ) : query.isPending ? (
        <ul className="grid grid-cols-2 gap-3" aria-hidden>
          {[0, 1, 2, 3].map((n) => (
            <li key={n} className="aspect-[4/5] animate-pulse rounded-xl bg-muted" />
          ))}
        </ul>
      ) : items.length === 0 ? (
        <p className="rounded-xl border border-dashed px-3 py-8 text-center text-sm text-muted-foreground">
          {q ? t("exploreNoMatch", { q }) : t("exploreEmpty")}
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-3">
          {items.map((i) => {
            const creator = i.creator || t("creatorUnknown");
            return (
              <li key={i.id} className="min-w-0">
                <button
                  type="button"
                  onClick={() => onPick(i)}
                  className="block size-full overflow-hidden rounded-xl border bg-card text-left shadow-xs transition-colors hover:border-primary focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden"
                >
                  <span className="relative block aspect-video bg-muted">
                    {i.thumb ? (
                      <img src={i.thumb} alt="" loading="lazy" className="size-full object-cover" />
                    ) : (
                      <span className="grid size-full place-items-center">
                        <Film className="size-8 text-muted-foreground" aria-hidden />
                      </span>
                    )}
                    <span className="absolute right-2 bottom-2 grid size-8 place-items-center rounded-full bg-primary text-primary-foreground">
                      <Play className="size-4" aria-hidden />
                    </span>
                    {i.kind === "short" && (
                      <span className="absolute top-2 left-2 rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">
                        {t("tabShorts")}
                      </span>
                    )}
                  </span>
                  <span className="block space-y-1.5 p-2.5">
                    <span className="line-clamp-2 text-sm leading-snug font-semibold break-words">{i.title}</span>
                    <span className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-1.5">
                      <Avatar className="size-5 shrink-0">
                        {i.creatorPhoto && <AvatarImage src={i.creatorPhoto} alt="" />}
                        <AvatarFallback className="text-[10px]">{creator.charAt(0).toUpperCase()}</AvatarFallback>
                      </Avatar>
                      <span className="truncate text-xs text-muted-foreground">{creator}</span>
                    </span>
                    <span className="flex flex-wrap gap-1">
                      {i.langs.map((l) => (
                        <span key={l} lang={l} className="rounded-full border px-2 py-0.5 text-xs">
                          {language(l).native}
                        </span>
                      ))}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
