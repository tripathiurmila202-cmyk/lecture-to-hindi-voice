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

function hindiVoice(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices();
  return (
    voices.find((v) => v.lang.replace("_", "-").toLowerCase() === "hi-in") ??
    voices.find((v) => v.lang.toLowerCase().startsWith("hi")) ??
    null
  );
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
      u.lang = "hi-IN";
      const voice = hindiVoice();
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
