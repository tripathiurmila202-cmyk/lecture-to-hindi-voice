// Hindi voice-over using the device's built-in voice. Browser-only: call from effects and handlers.

/** Short pieces keep browsers from cutting long sentences off mid-way. */
export function splitForSpeech(text: string, max = 180): string[] {
  const sentences = text.match(/[^।.!?]+[।.!?]*\s*/g) ?? [text];
  const parts: string[] = [];
  for (const s of sentences) {
    let rest = s.trim();
    while (rest.length > max) {
      let cut = rest.lastIndexOf(" ", max);
      if (cut < max * 0.5) cut = max;
      parts.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    if (rest) parts.push(rest);
  }
  return parts;
}

export function speechSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

/** The device's voices for a language such as "hi-IN", best match first. */
export function voicesFor(bcp: string): SpeechSynthesisVoice[] {
  if (!speechSupported()) return [];
  const want = bcp.toLowerCase();
  const base = want.split("-")[0] ?? want;
  const norm = (v: SpeechSynthesisVoice) => v.lang.replace("_", "-").toLowerCase();
  const all = window.speechSynthesis.getVoices().filter((v) => norm(v).split("-")[0] === base);
  return [...all.filter((v) => norm(v) === want), ...all.filter((v) => norm(v) !== want)];
}

function pickVoice(bcp: string, voiceURI: string): SpeechSynthesisVoice | null {
  const list = voicesFor(bcp);
  return list.find((v) => v.voiceURI === voiceURI) ?? list[0] ?? null;
}

function hindiVoice(): SpeechSynthesisVoice | null {
  return pickVoice("hi-IN", "");
}

export function hasHindiVoice(): boolean {
  return speechSupported() && hindiVoice() !== null;
}

/** Phones only allow speech that starts from a tap: call this inside the tap handler. */
export function unlockSpeech() {
  if (!speechSupported()) return;
  const u = new SpeechSynthesisUtterance(" ");
  u.volume = 0;
  u.lang = "hi-IN";
  window.speechSynthesis.speak(u);
}

export class HindiSpeaker {
  private token = 0;
  private current: SpeechSynthesisUtterance | null = null;
  speaking = false;
  rate = 1;
  /** Language and device voice to speak with; Hindi with the default voice unless changed. */
  lang = "hi-IN";
  voiceURI = "";

  /** Speaks the text, replacing anything being spoken, and calls onDone when it finishes. */
  speak(text: string, onDone?: () => void) {
    this.cancel();
    if (!speechSupported() || !text.trim()) {
      onDone?.();
      return;
    }
    const my = ++this.token;
    const parts = splitForSpeech(text);
    this.speaking = true;
    const next = (i: number) => {
      if (my !== this.token) return;
      const part = parts[i];
      if (part === undefined) {
        this.speaking = false;
        this.current = null;
        onDone?.();
        return;
      }
      const u = new SpeechSynthesisUtterance(part);
      u.lang = this.lang;
      const voice = pickVoice(this.lang, this.voiceURI);
      if (voice) u.voice = voice;
      u.rate = this.rate;
      u.onend = () => next(i + 1);
      u.onerror = () => next(i + 1);
      this.current = u;
      window.speechSynthesis.speak(u);
    };
    next(0);
  }

  cancel() {
    this.token++;
    this.speaking = false;
    this.current = null;
    if (speechSupported()) window.speechSynthesis.cancel();
  }
}
