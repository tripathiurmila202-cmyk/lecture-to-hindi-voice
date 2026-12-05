import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Mic, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { chunkText, newSpeech } from "@/lib/chunking";
import { useLang, type StringKey } from "@/lib/i18n";
import { translateChunk } from "@/lib/lecture.functions";
import type { SavedLecture } from "@/lib/saved";
import { HindiSpeaker, unlockSpeech } from "@/lib/speech";

interface RecognitionResultEvent {
  resultIndex: number;
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
}
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: RecognitionResultEvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

interface Line {
  id: number;
  original: string;
  hindi: string | null;
}

export function MicLecture({ onSave }: { onSave: (l: SavedLecture) => void }) {
  const { t, lang } = useLang();
  const translate = useServerFn(translateChunk);
  const [source, setSource] = useState<"en-US" | "ja-JP">("en-US");
  const [listening, setListening] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [message, setMessage] = useState<StringKey | null>(null);

  const recRef = useRef<Recognition | null>(null);
  const listeningRef = useRef(false);
  const lastHeardRef = useRef("");
  const linesRef = useRef<Line[]>([]);
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const speakerRef = useRef<HindiSpeaker | null>(null);
  const spokenRef = useRef(0);
  const sessionRef = useRef({ id: "", createdAt: 0, title: "" });
  const idRef = useRef(0);

  const update = (next: Line[]) => {
    linesRef.current = next;
    setLines(next);
  };

  // Speaks translated lines in the order they were heard, one after another.
  const pump = () => {
    const speaker = speakerRef.current;
    if (!speaker || speaker.speaking) return;
    const line = linesRef.current[spokenRef.current];
    if (!line || line.hindi === null) return;
    speaker.speak(line.hindi, () => {
      spokenRef.current++;
      pump();
    });
  };

  const heard = (said: string) => {
    for (const piece of chunkText(said)) {
      const id = ++idRef.current;
      update([...linesRef.current, { id, original: piece, hindi: null }]);
      const session = sessionRef.current;
      queueRef.current = queueRef.current.then(async () => {
        if (session.id !== sessionRef.current.id) return;
        let hindi = "";
        try {
          const res = await translate({ data: { text: piece } });
          hindi = res.hindi;
          if (res.error) setMessage("errFailed");
        } catch {
          setMessage("errFailed");
        }
        if (session.id !== sessionRef.current.id) return;
        update(linesRef.current.map((l) => (l.id === id ? { ...l, hindi } : l)));
        const done = linesRef.current.filter((l) => l.hindi);
        if (done.length) {
          onSave({
            id: session.id,
            title: session.title,
            source: "mic",
            createdAt: session.createdAt,
            original: linesRef.current.map((l) => l.original).join("\n"),
            hindi: done.map((l) => l.hindi).join("\n"),
          });
        }
        pump();
      });
    }
  };

  const stop = () => {
    listeningRef.current = false;
    setListening(false);
    recRef.current?.stop();
    recRef.current = null;
  };

  const start = () => {
    const Ctor = recognitionCtor();
    if (!Ctor) return setMessage("micUnsupported");
    unlockSpeech();
    speakerRef.current?.cancel();
    speakerRef.current = new HindiSpeaker();
    const createdAt = Date.now();
    sessionRef.current = {
      id: `mic-${createdAt}`,
      createdAt,
      title: `${t("liveTitle")} · ${new Date(createdAt).toLocaleString(lang === "hi" ? "hi-IN" : "en-IN", { dateStyle: "medium", timeStyle: "short" })}`,
    };
    spokenRef.current = 0;
    lastHeardRef.current = "";
    queueRef.current = Promise.resolve();
    update([]);
    setMessage(null);

    const rec = new Ctor();
    rec.lang = source;
    rec.continuous = true;
    // Only finished phrases are used, so half-heard phrases are never translated or repeated.
    rec.interimResults = false;
    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const result = e.results[i];
        if (!result?.isFinal) continue;
        const said = result[0]?.transcript ?? "";
        const fresh = newSpeech(lastHeardRef.current, said);
        lastHeardRef.current = said;
        if (fresh) heard(fresh);
      }
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        setMessage("micDenied");
        stop();
      }
    };
    rec.onend = () => {
      // Browsers end a session after a silence: start again so listening stays continuous.
      if (!listeningRef.current || recRef.current !== rec) return;
      lastHeardRef.current = "";
      try {
        rec.start();
      } catch {
        stop();
      }
    };
    recRef.current = rec;
    listeningRef.current = true;
    setListening(true);
    try {
      rec.start();
    } catch {
      stop();
      setMessage("micUnsupported");
    }
  };

  useEffect(
    () => () => {
      listeningRef.current = false;
      recRef.current?.abort();
      sessionRef.current = { id: "", createdAt: 0, title: "" };
      speakerRef.current?.cancel();
    },
    [],
  );

  return (
    <div className="space-y-3">
      <p className="text-sm font-semibold">{t("tabMic")}</p>
      <fieldset disabled={listening} className="grid grid-cols-2 gap-2">
        <legend className="mb-1.5 text-xs text-muted-foreground">{t("micLang")}</legend>
        {(["en-US", "ja-JP"] as const).map((code) => (
          <Button
            key={code}
            type="button"
            variant={source === code ? "secondary" : "outline"}
            aria-pressed={source === code}
            onClick={() => setSource(code)}
          >
            {code === "en-US" ? t("english") : t("japanese")}
          </Button>
        ))}
      </fieldset>

      {listening ? (
        <Button size="lg" variant="destructive" className="h-12 w-full text-base" onClick={stop}>
          <Square className="size-4" aria-hidden />
          {t("micStop")}
        </Button>
      ) : (
        <Button size="lg" className="h-12 w-full text-base" onClick={start}>
          <Mic className="size-5" aria-hidden />
          {t("micStart")}
        </Button>
      )}

      {message && (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {t(message)}
        </p>
      )}

      <div className="rounded-xl border bg-card p-3" aria-live="polite">
        {listening && (
          <p className="mb-2 flex items-center gap-2 text-sm font-medium text-accent-strong">
            <span className="size-2.5 shrink-0 animate-pulse rounded-full bg-destructive" aria-hidden />
            {t("micListening")}
          </p>
        )}
        {lines.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("micEmpty")}</p>
        ) : (
          <ul className="space-y-3">
            {lines.map((l) => (
              <li key={l.id}>
                <p className="text-xs text-muted-foreground">{l.original}</p>
                <p lang="hi" className="text-base leading-relaxed">
                  {l.hindi ?? "…"}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="text-xs text-muted-foreground">{t("micTip")}</p>
    </div>
  );
}
