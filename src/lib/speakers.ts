// Dubbing voices. Browser-only: create and use from effects and handlers.
import { HindiSpeaker } from "./speech";

export interface Speaker {
  readonly speaking: boolean;
  /** Playback speed of the video; the voice keeps pace with it. */
  rate: number;
  /** Starts getting piece `i` ready ahead of time. */
  prepare(i: number): void;
  isReady(i: number): boolean;
  speak(i: number, text: string, onDone: () => void): void;
  cancel(): void;
}

/** Free voice: the device's own voice for the language. */
export class DeviceSpeaker implements Speaker {
  private inner = new HindiSpeaker();
  rate = 1;
  constructor(bcp: string, voiceURI: string) {
    this.inner.lang = bcp;
    this.inner.voiceURI = voiceURI;
  }
  get speaking() {
    return this.inner.speaking;
  }
  prepare() {}
  isReady() {
    return true;
  }
  speak(_i: number, text: string, onDone: () => void) {
    this.inner.rate = Math.min(2, this.rate * 1.1);
    this.inner.speak(text, onDone);
  }
  cancel() {
    this.inner.cancel();
  }
}

// A moment of silence: playing it inside a tap lets phones play the dubbed audio later.
export const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAwF0AAIC7AAACABAAZGF0YQAAAAA=";

/** Premium voice: plays generated audio per piece, and uses the free voice for any piece that failed. */
export class PremiumSpeaker implements Speaker {
  private audio = new Audio();
  private urls = new Map<number, string | null>();
  private pending = new Set<number>();
  private token = 0;
  private playing = false;
  rate = 1;

  constructor(
    private getUrl: (i: number) => Promise<string | null>,
    private fallback: Speaker,
  ) {}

  /** Call inside the tap that starts playback. */
  unlock() {
    this.audio.src = SILENCE;
    void this.audio.play().catch(() => undefined);
  }
  get speaking() {
    return this.playing || this.fallback.speaking;
  }
  prepare(i: number) {
    if (this.urls.has(i) || this.pending.has(i)) return;
    this.pending.add(i);
    void this.getUrl(i)
      .catch(() => null)
      .then((url) => {
        this.pending.delete(i);
        this.urls.set(i, url);
      });
  }
  isReady(i: number) {
    return this.urls.has(i);
  }
  speak(i: number, text: string, onDone: () => void) {
    this.cancel();
    const url = this.urls.get(i);
    if (!url) {
      this.fallback.rate = this.rate;
      this.fallback.speak(i, text, onDone);
      return;
    }
    const my = ++this.token;
    const finish = () => {
      if (my !== this.token) return;
      this.playing = false;
      onDone();
    };
    this.playing = true;
    this.audio.onended = finish;
    this.audio.onerror = finish;
    this.audio.src = url;
    this.audio.defaultPlaybackRate = this.rate;
    this.audio.playbackRate = this.rate;
    void this.audio.play().catch(finish);
  }
  cancel() {
    this.token++;
    this.playing = false;
    this.audio.onended = null;
    this.audio.onerror = null;
    this.audio.pause();
    this.fallback.cancel();
  }
}
