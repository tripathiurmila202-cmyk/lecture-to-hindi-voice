import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Square, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { chunkText } from "@/lib/chunking";
import { useLang } from "@/lib/i18n";
import { translateChunk } from "@/lib/lecture.functions";
import type { SavedLecture } from "@/lib/saved";
import { HindiSpeaker, unlockSpeech } from "@/lib/speech";

export function TextLecture({ onSave }: { onSave: (l: SavedLecture) => void }) {
  const { t } = useLang();
  const translate = useServerFn(translateChunk);
  const [text, setText] = useState("");
  const [hindi, setHindi] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [running, setRunning] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [failed, setFailed] = useState(false);

  const runRef = useRef(0);
  const speakerRef = useRef<HindiSpeaker | null>(null);
  const hindiRef = useRef<string[]>([]);
  const nextRef = useRef(0);

  useEffect(
    () => () => {
      runRef.current++;
      speakerRef.current?.cancel();
    },
    [],
  );

  const pump = (run: number) => {
    const speaker = speakerRef.current;
    if (!speaker || run !== runRef.current || speaker.speaking) return;
    const line = hindiRef.current[nextRef.current];
    if (line === undefined) return setSpeaking(false);
    setSpeaking(true);
    speaker.speak(line, () => {
      nextRef.current++;
      pump(run);
    });
  };

  const stop = () => {
    runRef.current++;
    speakerRef.current?.cancel();
    setRunning(false);
    setSpeaking(false);
  };

  const start = async () => {
    const pieces = chunkText(text);
    if (!pieces.length) return;
    unlockSpeech();
    speakerRef.current?.cancel();
    speakerRef.current = new HindiSpeaker();
    const run = ++runRef.current;
    hindiRef.current = [];
    nextRef.current = 0;
    setHindi([]);
    setTotal(pieces.length);
    setFailed(false);
    setRunning(true);
    const createdAt = Date.now();
    const title = text.replace(/\s+/g, " ").trim().slice(0, 60);

    for (const piece of pieces) {
      let line = "";
      try {
        const res = await translate({ data: { text: piece } });
        if (res.error) throw new Error(res.error);
        line = res.hindi;
      } catch {
        if (run === runRef.current) {
          setFailed(true);
          setRunning(false);
        }
        return;
      }
      if (run !== runRef.current) return;
      hindiRef.current = [...hindiRef.current, line];
      setHindi(hindiRef.current);
      onSave({
        id: `text-${createdAt}`,
        title,
        source: "text",
        createdAt,
        original: text,
        hindi: hindiRef.current.join("\n\n"),
      });
      pump(run);
    }
    if (run === runRef.current) setRunning(false);
  };

  const active = running || speaking;

  return (
    <div className="space-y-3">
      <label htmlFor="lecture-text" className="text-sm font-semibold">
        {t("tabText")}
      </label>
      <Textarea
        id="lecture-text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={t("textPlaceholder")}
        className="min-h-40 text-base"
      />
      {active ? (
        <Button size="lg" variant="outline" className="h-12 w-full text-base" onClick={stop}>
          <Square className="size-4" aria-hidden />
          {t("stop")}
        </Button>
      ) : (
        <Button size="lg" className="h-12 w-full text-base" disabled={!text.trim()} onClick={() => void start()}>
          <Volume2 className="size-5" aria-hidden />
          {t("translateSpeak")}
        </Button>
      )}

      {failed && (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {t("errFailed")}
        </p>
      )}

      {total > 0 && (
        <div className="space-y-2">
          <div className="rounded-lg bg-muted px-3 py-2 text-sm" aria-live="polite">
            <span className="flex items-center gap-2">
              {running && <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden />}
              {hindi.length === total ? t("allDone") : t("progress", { done: hindi.length, total })}
            </span>
            <Progress value={(hindi.length / total) * 100} className="mt-2 h-1.5" />
          </div>
          {hindi.length > 0 && (
            <div lang="hi" data-testid="hindi-output" className="space-y-3 rounded-xl border bg-card p-3 text-base leading-relaxed">
              {hindi.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
