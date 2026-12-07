import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Check, KeyRound, Loader2, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLang, type StringKey } from "@/lib/i18n";
import { PREMIUM_VOICES, language, type LangCode, type PremiumVoice } from "@/lib/languages";
import { GEMINI_KEY_STORAGE, type VoiceChoice } from "@/lib/settings";
import { SILENCE } from "@/lib/speakers";
import { HindiSpeaker, speechSupported, voicesFor } from "@/lib/speech";
import { previewVoice } from "@/lib/studio.functions";

export const VOICE_ERRORS: Record<string, StringKey> = {
  needKey: "voiceNeedKey",
  key: "voiceBadKey",
  limit: "voiceLimit",
  missing: "voiceFailed",
  failed: "voiceFailed",
};

/** The Gemini key saved on this device, or undefined when none usable is saved. */
export function storedGeminiKey(): string | undefined {
  const key = window.localStorage.getItem(GEMINI_KEY_STORAGE)?.trim() ?? "";
  return key.length >= 10 ? key : undefined;
}

interface Props {
  lang: LangCode;
  choice: VoiceChoice;
  onChange: (choice: VoiceChoice) => void;
}

export function VoiceSettings({ lang, choice, onChange }: Props) {
  const { t } = useLang();
  const preview = useServerFn(previewVoice);
  const info = language(lang);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [key, setKey] = useState("");
  const [keySaved, setKeySaved] = useState(false);
  const [loadingVoice, setLoadingVoice] = useState<PremiumVoice | null>(null);
  const [note, setNote] = useState<StringKey | null>(null);
  const speakerRef = useRef<HindiSpeaker | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const stored = window.localStorage.getItem(GEMINI_KEY_STORAGE);
    if (stored) {
      setKey(stored);
      setKeySaved(true);
    }
    return () => audioRef.current?.pause();
  }, []);

  useEffect(() => {
    if (!speechSupported()) return;
    // Voices load a moment after the page; read them again once they arrive.
    const read = () => setVoices(voicesFor(info.bcp));
    read();
    window.speechSynthesis.addEventListener("voiceschanged", read);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", read);
  }, [info.bcp]);

  const sampleFree = (voiceURI: string) => {
    audioRef.current?.pause();
    const speaker = (speakerRef.current ??= new HindiSpeaker());
    speaker.lang = info.bcp;
    speaker.voiceURI = voiceURI;
    speaker.speak(info.sample);
  };

  const samplePremium = async (voice: PremiumVoice) => {
    speakerRef.current?.cancel();
    // Started inside the tap so phones allow the sample to play once it arrives.
    const audio = (audioRef.current ??= new Audio());
    audio.src = SILENCE;
    void audio.play().catch(() => undefined);
    setNote(null);
    setLoadingVoice(voice);
    try {
      const res = await preview({ data: { lang, voice, geminiKey: storedGeminiKey() } });
      if (res.error === null) {
        audio.src = res.url;
        await audio.play().catch(() => undefined);
      } else setNote(VOICE_ERRORS[res.error] ?? "voiceFailed");
    } catch {
      setNote("voiceFailed");
    } finally {
      setLoadingVoice(null);
    }
  };

  const row = (name: string, selected: boolean, onPick: () => void, onSample: () => void, loading = false) => (
    <li key={name} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
      <button
        type="button"
        aria-pressed={selected}
        onClick={onPick}
        className={`flex min-w-0 items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
          selected ? "border-primary bg-primary/10 font-semibold" : "bg-card hover:bg-muted"
        }`}
      >
        <span className="min-w-0 truncate">{name}</span>
        {selected && (
          <span className="ml-auto flex shrink-0 items-center gap-1 text-xs text-success">
            <Check className="size-3.5" aria-hidden />
            {t("inUse")}
          </span>
        )}
      </button>
      <Button type="button" variant="outline" size="sm" className="h-9 shrink-0" disabled={loading} onClick={onSample}>
        {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Play className="size-4" aria-hidden />}
        {t("listenSample")}
      </Button>
    </li>
  );

  const free = choice.mode === "free";

  return (
    <Tabs defaultValue={choice.mode} className="space-y-2">
      <TabsList className="grid h-auto w-full grid-cols-2">
        <TabsTrigger value="free" className="h-auto py-1.5 text-xs whitespace-normal sm:text-sm">
          {t("voiceFree")}
        </TabsTrigger>
        <TabsTrigger value="premium" className="h-auto py-1.5 text-xs whitespace-normal sm:text-sm">
          {t("voicePremium")}
        </TabsTrigger>
      </TabsList>

      <TabsContent value="free" className="mt-0 space-y-2">
        <p className="text-xs text-muted-foreground">{t("voiceFreeHelp")}</p>
        <ul className="space-y-1.5">
          {row(
            t("voiceDefault"),
            free && !voices.some((v) => v.voiceURI === choice.freeVoice),
            () => onChange({ ...choice, mode: "free", freeVoice: "" }),
            () => sampleFree(""),
          )}
          {voices.map((v) =>
            row(
              v.name,
              free && choice.freeVoice === v.voiceURI,
              () => onChange({ ...choice, mode: "free", freeVoice: v.voiceURI }),
              () => sampleFree(v.voiceURI),
            ),
          )}
        </ul>
        {voices.length === 0 && <p className="text-xs text-muted-foreground">{t("voiceNone")}</p>}
      </TabsContent>

      <TabsContent value="premium" className="mt-0 space-y-2">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const value = key.trim();
            if (value) window.localStorage.setItem(GEMINI_KEY_STORAGE, value);
            else window.localStorage.removeItem(GEMINI_KEY_STORAGE);
            setKeySaved(Boolean(value));
            setNote(null);
          }}
        >
          <label htmlFor="gemini-key" className="flex items-center gap-1.5 text-sm font-semibold">
            <KeyRound className="size-4 shrink-0 text-accent-strong" aria-hidden />
            {t("geminiKeyLabel")}
          </label>
          <div className="mt-1.5 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <Input
              id="gemini-key"
              type="password"
              autoComplete="off"
              value={key}
              placeholder={t("keyPlaceholder")}
              onChange={(e) => {
                setKey(e.target.value);
                setKeySaved(false);
              }}
              className="h-10 min-w-0"
            />
            <Button type="submit" className="h-10 shrink-0">
              {t("save")}
            </Button>
          </div>
          <p className="mt-1 text-xs text-muted-foreground" aria-live="polite">
            {keySaved ? <span className="text-success">{t("saved")}</span> : t("geminiHelp")}
          </p>
        </form>
        <ul className="space-y-1.5">
          {PREMIUM_VOICES.map((v) =>
            row(
              v,
              !free && choice.premiumVoice === v,
              () => onChange({ ...choice, mode: "premium", premiumVoice: v }),
              () => void samplePremium(v),
              loadingVoice === v,
            ),
          )}
        </ul>
        {note && (
          <p role="alert" className="rounded-lg border border-accent bg-accent/20 px-3 py-2 text-sm">
            {t(note)}
          </p>
        )}
      </TabsContent>
    </Tabs>
  );
}
