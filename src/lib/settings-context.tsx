import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import {
  DEFAULT_PREFS,
  DEFAULT_VOICE,
  loadPrefs,
  loadVoiceChoice,
  savePrefs,
  saveVoiceChoice,
  type Prefs,
  type VoiceChoice,
} from "./settings";

interface SettingsValue {
  voice: VoiceChoice;
  setVoice: (choice: VoiceChoice) => void;
  prefs: Prefs;
  update: (patch: Partial<Prefs>) => void;
}

const SettingsContext = createContext<SettingsValue | null>(null);

/** Shares the choices made in the Settings panel with the video studio. Kept on the device. */
export function SettingsProvider({ children }: { children: ReactNode }) {
  const [voice, setVoiceState] = useState<VoiceChoice>(DEFAULT_VOICE);
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);

  useEffect(() => {
    setVoiceState(loadVoiceChoice());
    setPrefs(loadPrefs());
  }, []);

  const setVoice = useCallback((choice: VoiceChoice) => {
    setVoiceState(choice);
    saveVoiceChoice(choice);
  }, []);

  const update = useCallback((patch: Partial<Prefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrefs(next);
      return next;
    });
  }, []);

  return <SettingsContext.Provider value={{ voice, setVoice, prefs, update }}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsValue {
  const value = useContext(SettingsContext);
  if (!value) throw new Error("useSettings must be used inside SettingsProvider");
  return value;
}
