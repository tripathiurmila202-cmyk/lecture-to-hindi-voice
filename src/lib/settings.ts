import { PREMIUM_VOICES, language, type LangCode, type PremiumVoice } from "./languages";

// Kept on the device only. Read in effects or handlers, never while rendering on the server.
export const GEMINI_KEY_STORAGE = "vidyavani.geminiKey";
const VOICE_STORAGE = "vidyavani.voice";

export interface VoiceChoice {
  mode: "free" | "premium";
  /** Device voice id; empty means the device's default voice for the language. */
  freeVoice: string;
  premiumVoice: PremiumVoice;
}

export const DEFAULT_VOICE: VoiceChoice = { mode: "free", freeVoice: "", premiumVoice: "Kore" };

export function loadVoiceChoice(): VoiceChoice {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(VOICE_STORAGE) ?? "null");
    if (!raw || typeof raw !== "object") return DEFAULT_VOICE;
    const v = raw as Record<string, unknown>;
    const premium = PREMIUM_VOICES.find((p) => p === v["premiumVoice"]) ?? DEFAULT_VOICE.premiumVoice;
    return {
      mode: v["mode"] === "premium" ? "premium" : "free",
      freeVoice: typeof v["freeVoice"] === "string" ? v["freeVoice"] : "",
      premiumVoice: premium,
    };
  } catch {
    return DEFAULT_VOICE;
  }
}

export function saveVoiceChoice(choice: VoiceChoice) {
  window.localStorage.setItem(VOICE_STORAGE, JSON.stringify(choice));
}

const PREFS_STORAGE = "vidyavani.prefs";
export const SPEEDS = [0.75, 1, 1.25, 1.5] as const;

/** Playback choices made in Settings. */
export interface Prefs {
  rate: number;
  originalAudio: boolean;
  target: LangCode;
}

export const DEFAULT_PREFS: Prefs = { rate: 1, originalAudio: false, target: "hi" };

export function loadPrefs(): Prefs {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(PREFS_STORAGE) ?? "null");
    if (!raw || typeof raw !== "object") return DEFAULT_PREFS;
    const v = raw as Record<string, unknown>;
    return {
      rate: SPEEDS.find((s) => s === v["rate"]) ?? 1,
      originalAudio: v["originalAudio"] === true,
      target: typeof v["target"] === "string" ? language(v["target"]).code : DEFAULT_PREFS.target,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePrefs(prefs: Prefs) {
  window.localStorage.setItem(PREFS_STORAGE, JSON.stringify(prefs));
}
