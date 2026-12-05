import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Play, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { chunkSegments, chunkText, youtubeId } from "@/lib/chunking";
import { useLang, type StringKey } from "@/lib/i18n";
import { fetchTranscript, translateChunk } from "@/lib/lecture.functions";
import { API_KEY_STORAGE, type SavedLecture } from "@/lib/saved";
import { HindiSpeaker, unlockSpeech } from "@/lib/speech";
import { loadYouTube, type YTPlayer } from "@/lib/youtube-player";

interface Chunk {
  text: string;
  /** Seconds into the video; -1 until known. */
  start: number;
  /** null until translated. */
  hindi: string | null;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function YoutubeLecture({ onSave }: { onSave: (l: SavedLecture) => void }) {
  const { t } = useLang();
  const getTranscript = useServerFn(fetchTranscript);
  const translate = useServerFn(translateChunk);

  const [link, setLink] = useState("");
  const [video, setVideo] = useState<{ id: string; run: number } | null>(null);
  const [chunks, setChunks] = useState<Chunk[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<StringKey | null>(null);
  const [stalled, setStalled] = useState(false);
  const [active, setActive] = useState(-1);
  const [holding, setHolding] = useState(false);

  const mountRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const speakerRef = useRef<HindiSpeaker | null>(null);
  const chunksRef = useRef<Chunk[]>([]);
  const runRef = useRef(0);
  const priorityRef = useRef(0);
  const heldRef = useRef<"wait" | "speech" | null>(null);
  const spokenRef = useRef(-1);
  const speakingRef = useRef(-1);
  const timedRef = useRef(true);
  const metaRef = useRef({ id: "", url: "", createdAt: 0, title: "" });
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;

  const setAll = useCallback((next: Chunk[]) => {
    chunksRef.current = next;
    setChunks(next);
  }, []);

  const runTranslation = useCallback(
    async (run: number) => {
      setStalled(false);
      while (run === runRef.current) {
        const list = chunksRef.current;
        const from = priorityRef.current;
        let i = list.findIndex((c, idx) => idx >= from && c.hindi === null);
        if (i < 0) i = list.findIndex((c) => c.hindi === null);
        const chunk = list[i];
        if (!chunk) return;
        let hindi = "";
        try {
          const res = await translate({ data: { text: chunk.text } });
          if (res.error) throw new Error(res.error);
          hindi = res.hindi;
        } catch {
          if (run === runRef.current) setStalled(true);
          return;
        }
        if (run !== runRef.current) return;
        const next = chunksRef.current.map((c, idx) => (idx === i ? { ...c, hindi } : c));
        setAll(next);
        const meta = metaRef.current;
        onSaveRef.current({
          id: meta.id,
          title: meta.title || `YouTube · ${meta.url}`,
          source: "youtube",
          url: meta.url,
          createdAt: meta.createdAt,
          original: next.map((c) => c.text).join("\n\n"),
          hindi: next
            .filter((c) => c.hindi)
            .map((c) => c.hindi)
            .join("\n\n"),
        });
      }
    },
    [setAll, translate],
  );

  const start = async () => {
    const id = youtubeId(link);
    if (!id) return setMessage("badLink");
    const apiKey = window.localStorage.getItem(API_KEY_STORAGE);
    if (!apiKey) return setMessage("needKey");

    unlockSpeech();
    speakerRef.current?.cancel();
    const run = ++runRef.current;
    const url = `https://www.youtube.com/watch?v=${id}`;
    metaRef.current = { id: `yt-${id}-${Date.now()}`, url, createdAt: Date.now(), title: "" };
    priorityRef.current = 0;
    heldRef.current = null;
    spokenRef.current = -1;
    speakingRef.current = -1;
    setAll([]);
    setActive(-1);
    setHolding(false);
    setMessage(null);
    setStalled(false);
    setBusy(true);
    setVideo({ id, run });

    try {
      let res = await getTranscript({ data: { apiKey, url } });
      for (let tries = 0; res.status === "pending" && tries < 150; tries++) {
        await wait(2500);
        if (run !== runRef.current) return;
        res = await getTranscript({ data: { apiKey, url, jobId: res.jobId } });
      }
      if (run !== runRef.current) return;
      if (res.status !== "ready") {
        const code = res.status === "error" ? res.code : "failed";
        setMessage(code === "key" ? "errKey" : code === "limit" ? "errLimit" : code === "none" ? "errNone" : "errFailed");
        setVideo(null);
        return;
      }
      timedRef.current = res.timed;
      const pieces: Chunk[] = res.timed
        ? chunkSegments(res.segments).map((c) => ({ ...c, hindi: null }))
        : chunkText(res.segments.map((s) => s.text).join(" ")).map((text) => ({ text, start: -1, hindi: null }));
      if (!pieces.length) {
        setMessage("errNone");
        setVideo(null);
        return;
      }
      setAll(pieces);
      setBusy(false);
      void runTranslation(run);
    } catch {
      if (run === runRef.current) {
        setMessage("errFailed");
        setVideo(null);
      }
    } finally {
      if (run === runRef.current) setBusy(false);
    }
  };

  // The muted video and the clock that keeps the Hindi voice in step with it.
  useEffect(() => {
    if (!video) return;
    const mount = mountRef.current;
    if (!mount) return;
    let cancelled = false;
    const speaker = new HindiSpeaker();
    speaker.rate = 1.1;
    speakerRef.current = speaker;
    const target = document.createElement("div");
    mount.appendChild(target);

    void loadYouTube().then((YT) => {
      if (cancelled) return;
      playerRef.current = new YT.Player(target, {
        videoId: video.id,
        width: "100%",
        height: "100%",
        playerVars: { autoplay: 1, mute: 1, playsinline: 1, rel: 0 },
        events: {
          onReady: (e) => {
            e.target.mute();
            e.target.playVideo();
          },
          onError: () => {
            runRef.current++;
            speaker.cancel();
            setMessage("errVideo");
            setVideo(null);
          },
        },
      });
    });

    const hold = (kind: "wait" | "speech", p: YTPlayer) => {
      heldRef.current = kind;
      setHolding(true);
      p.pauseVideo();
    };
    const release = (p: YTPlayer) => {
      heldRef.current = null;
      setHolding(false);
      p.playVideo();
    };

    const tick = () => {
      const p = playerRef.current;
      if (!p || typeof p.getPlayerState !== "function") return;
      const state = p.getPlayerState();
      const time = p.getCurrentTime();
      let list = chunksRef.current;

      const title = p.getVideoData().title;
      if (title) metaRef.current.title = title;

      // A transcript without timings is spread evenly over the video's length.
      const duration = p.getDuration();
      if (list.length && !timedRef.current && list[0]?.start === -1 && duration > 0) {
        const total = list.reduce((n, c) => n + c.text.length, 0);
        let seen = 0;
        list = list.map((c) => {
          const startAt = (seen / total) * duration;
          seen += c.text.length;
          return { ...c, start: startAt };
        });
        setAll(list);
      }

      let i = 0;
      for (let k = 0; k < list.length; k++) if ((list[k]?.start ?? 0) <= time) i = k;
      priorityRef.current = i;
      const ready = list[i] !== undefined && list[i]?.hindi !== null;

      if (heldRef.current) {
        if (state === 1) {
          heldRef.current = null;
          setHolding(false);
        } else {
          if (heldRef.current === "wait" && ready) release(p);
          return;
        }
      }
      if (state === 2) {
        if (speaker.speaking) {
          speaker.cancel();
          spokenRef.current = -1;
        }
        return;
      }
      if (state !== 1) return;

      if (speaker.speaking) {
        const j = speakingRef.current;
        if (i === j) return;
        if (i === j + 1) return hold("speech", p);
        speaker.cancel();
      }
      if (i === spokenRef.current) return;
      if (!ready) return hold("wait", p);

      spokenRef.current = i;
      speakingRef.current = i;
      setActive(i);
      speaker.speak(list[i]?.hindi ?? "", () => {
        const player = playerRef.current;
        if (heldRef.current === "speech" && player) release(player);
      });
    };
    const timer = window.setInterval(tick, 250);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      speaker.cancel();
      playerRef.current?.destroy();
      playerRef.current = null;
      mount.replaceChildren();
    };
  }, [video, setAll]);

  useEffect(() => () => void runRef.current++, []);

  const done = chunks.filter((c) => c.hindi !== null).length;
  const total = chunks.length;
  const caption = active >= 0 ? chunks[active]?.hindi : null;

  return (
    <div className="space-y-3">
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          void start();
        }}
      >
        <label htmlFor="yt-link" className="text-sm font-semibold">
          {t("tabYoutube")}
        </label>
        <Input
          id="yt-link"
          type="url"
          inputMode="url"
          value={link}
          placeholder={t("linkPlaceholder")}
          onChange={(e) => setLink(e.target.value)}
          className="h-11"
        />
        <Button type="submit" size="lg" className="h-12 w-full text-base" disabled={busy || !link.trim()}>
          {busy ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Play className="size-5" aria-hidden />}
          {t("translatePlay")}
        </Button>
      </form>

      {message && (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {t(message)}
        </p>
      )}

      {video && (
        <div className="space-y-3">
          <div
            ref={mountRef}
            className="aspect-video w-full overflow-hidden rounded-xl bg-foreground [&>iframe]:size-full"
          />
          <div className="rounded-lg bg-muted px-3 py-2 text-sm" aria-live="polite">
            {busy ? (
              <span className="flex items-center gap-2">
                <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden />
                {t("fetching")}
              </span>
            ) : (
              <>
                <span>{done === total && total > 0 ? t("allDone") : t("progress", { done, total })}</span>
                <Progress value={total ? (done / total) * 100 : 0} className="mt-2 h-1.5" />
              </>
            )}
          </div>
          {stalled && (
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              <span className="min-w-0">{t("errTranslate")}</span>
              <Button size="sm" variant="outline" className="shrink-0" onClick={() => void runTranslation(runRef.current)}>
                {t("continue")}
              </Button>
            </div>
          )}
          {total > 0 && (
            <div className="rounded-xl border bg-card p-3">
              <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-accent-strong uppercase">
                <Volume2 className="size-4 shrink-0" aria-hidden />
                {t("nowSaying")}
              </p>
              <p lang="hi" className="mt-1.5 text-base leading-relaxed">
                {caption || (holding || active < 0 ? t("waitingVoice") : "")}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
