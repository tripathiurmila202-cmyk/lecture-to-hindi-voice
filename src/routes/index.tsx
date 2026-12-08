import { useCallback, useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { ApiKeyBar } from "@/components/ApiKeyBar";
import { AppHeader } from "@/components/AppHeader";
import { Explore } from "@/components/Explore";
import { Studio, type StudioPreset } from "@/components/Studio";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import type { FeedItem } from "@/lib/feed";
import { useLang } from "@/lib/i18n";
import { upsertLecture, type SavedLecture } from "@/lib/saved";

interface HomeSearch {
  item?: string;
  q?: string;
}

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
  validateSearch: (s: Record<string, unknown>): HomeSearch => {
    const out: HomeSearch = {};
    if (typeof s["item"] === "string") out.item = s["item"];
    if (typeof s["q"] === "string" && s["q"]) out.q = s["q"].slice(0, 100);
    return out;
  },
  component: Home,
});

function Home() {
  const { t } = useLang();
  const { item, q = "" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { user } = useAuth();
  const [preset, setPreset] = useState<StudioPreset | null>(null);
  const [full, setFull] = useState(false);
  const [text, setText] = useState(q);
  const studioRef = useRef<HTMLElement>(null);
  const exploreRef = useRef<HTMLElement>(null);

  // The search text lives in the address, so a search can be shared or reopened.
  useEffect(() => {
    const next = text.trim().slice(0, 100);
    if (next === q) return;
    const timer = window.setTimeout(() => {
      void navigate({
        to: ".",
        search: (prev) => {
          const out: HomeSearch = {};
          if (prev.item) out.item = prev.item;
          if (next) out.q = next;
          return out;
        },
        replace: true,
        resetScroll: false,
      });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [text, q, navigate]);

  // Opening an item from My Library fills the studio with it.
  useEffect(() => {
    if (!item || !user) return;
    let off = false;
    void supabase
      .from("library_items")
      .select("kind, source, url, storage_path, title, target_lang, is_public")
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
          isPublic: data.is_public,
        });
      });
    return () => {
      off = true;
    };
  }, [item, user]);

  // Picking a card in the gallery fills the studio with that video.
  const pick = useCallback((f: FeedItem) => {
    setPreset({
      kind: f.kind,
      source: f.source,
      url: f.url,
      storagePath: null,
      title: f.title,
      lang: f.langs[0] ?? "hi",
      isPublic: null,
      ...(f.source === "upload" ? { publicId: f.id } : {}),
    });
    studioRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const save = useCallback((lecture: SavedLecture) => {
    setFull(upsertLecture(lecture) === null);
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <main className="mx-auto w-full max-w-2xl space-y-5 px-4 pt-5 pb-16">
        <AppHeader />

        <form
          role="search"
          className="relative"
          onSubmit={(e) => {
            e.preventDefault();
            exploreRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
        >
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            enterKeyHint="search"
            value={text}
            maxLength={100}
            aria-label={t("searchPlaceholder")}
            placeholder={t("searchPlaceholder")}
            onChange={(e) => setText(e.target.value)}
            className="h-11 rounded-full bg-card pl-10"
          />
        </form>

        <section ref={studioRef} aria-label={t("tabStudio")} className="scroll-mt-4 rounded-2xl border bg-card/60 p-3 sm:p-4">
          <Studio onSave={save} preset={preset} />
        </section>

        <ApiKeyBar which="gemini" />

        {full && (
          <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {t("storageFull")}
          </p>
        )}

        <section ref={exploreRef} aria-label={t("exploreTitle")} className="scroll-mt-4">
          <Explore q={q} onPick={pick} />
        </section>
      </main>
    </div>
  );
}
