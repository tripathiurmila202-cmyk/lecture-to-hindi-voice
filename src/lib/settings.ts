import { PREMIUM_VOICES, type PremiumVoice } from "./languages";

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
