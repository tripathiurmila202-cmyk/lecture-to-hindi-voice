import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { LANG_STORAGE } from "./saved";

export type Lang = "en" | "hi";

const STRINGS = {
  tagline: { en: "Any English or Japanese lecture, in clear Hindi voice.", hi: "कोई भी अंग्रेज़ी या जापानी लेक्चर, साफ़ हिंदी आवाज़ में।" },
  free: { en: "Free for students · no coins, no limits", hi: "विद्यार्थियों के लिए मुफ़्त · कोई कॉइन नहीं, कोई सीमा नहीं" },
  keyLabel: { en: "Supadata API Key", hi: "Supadata API Key (कुंजी)" },
  keyPlaceholder: { en: "Paste your key here", hi: "अपनी कुंजी यहाँ चिपकाएँ" },
  save: { en: "Save", hi: "सेव करें" },
  saved: { en: "Saved on this device", hi: "इस डिवाइस पर सेव हो गई" },
  keyHelp: { en: "Needed only for YouTube links. Get a key at supadata.ai", hi: "सिर्फ़ YouTube लिंक के लिए ज़रूरी। कुंजी supadata.ai से लें" },
  tabYoutube: { en: "YouTube Lecture Link", hi: "YouTube लेक्चर लिंक" },
  tabText: { en: "Paste Lecture Text", hi: "लेक्चर टेक्स्ट चिपकाएँ" },
  tabMic: { en: "Live Audio Mic Listen", hi: "लाइव माइक से सुनें" },
  linkPlaceholder: { en: "https://www.youtube.com/watch?v=…", hi: "https://www.youtube.com/watch?v=…" },
  translatePlay: { en: "Translate & Play in Hindi", hi: "अनुवाद करें और हिंदी में चलाएँ" },
  stop: { en: "Stop", hi: "रोकें" },
  needKey: { en: "Save your Supadata API Key at the top first.", hi: "पहले ऊपर अपनी Supadata API Key सेव करें।" },
  badLink: { en: "This does not look like a YouTube link.", hi: "यह YouTube लिंक नहीं लग रहा।" },
  fetching: { en: "Getting the lecture's words…", hi: "लेक्चर के शब्द लाए जा रहे हैं…" },
  errKey: { en: "Supadata did not accept this key. Check it and save again.", hi: "Supadata ने यह कुंजी स्वीकार नहीं की। जाँचकर दोबारा सेव करें।" },
  errLimit: { en: "Your Supadata key has reached its limit. Try again later or use another key.", hi: "आपकी Supadata कुंजी की सीमा पूरी हो गई। बाद में कोशिश करें या दूसरी कुंजी लगाएँ।" },
  errNone: { en: "No transcript could be found for this video.", hi: "इस वीडियो के शब्द (ट्रांसक्रिप्ट) नहीं मिले।" },
  errFailed: { en: "Could not get the transcript. Please try again.", hi: "ट्रांसक्रिप्ट नहीं मिल पाया। फिर कोशिश करें।" },
  errVideo: { en: "This video cannot be played here. Its owner has blocked playing on other sites.", hi: "यह वीडियो यहाँ नहीं चल सकता। इसके मालिक ने दूसरी साइटों पर चलाना बंद किया है।" },
  errTranslate: { en: "Translation stopped. Tap to continue.", hi: "अनुवाद रुक गया। जारी रखने के लिए दबाएँ।" },
  continue: { en: "Continue translating", hi: "अनुवाद जारी रखें" },
  progress: { en: "Translated {done} of {total} parts", hi: "{total} में से {done} भाग का अनुवाद हुआ" },
  allDone: { en: "Whole lecture translated and saved", hi: "पूरा लेक्चर अनुवाद होकर सेव हो गया" },
  waitingVoice: { en: "Preparing the Hindi voice…", hi: "हिंदी आवाज़ तैयार हो रही है…" },
  nowSaying: { en: "Hindi voice-over", hi: "हिंदी आवाज़" },
  noVoice: { en: "This device has no Hindi voice installed, so the voice may sound wrong. Add Hindi under your device's text-to-speech settings.", hi: "इस डिवाइस में हिंदी आवाज़ नहीं है, इसलिए आवाज़ ठीक नहीं आ सकती। डिवाइस की टेक्स्ट-टू-स्पीच सेटिंग में हिंदी जोड़ें।" },
  textPlaceholder: { en: "Paste English or Japanese lecture text here…", hi: "अंग्रेज़ी या जापानी लेक्चर का टेक्स्ट यहाँ चिपकाएँ…" },
  translateSpeak: { en: "Translate & Speak in Hindi", hi: "अनुवाद करें और हिंदी में सुनाएँ" },
  micLang: { en: "Lecture language", hi: "लेक्चर की भाषा" },
  english: { en: "English", hi: "अंग्रेज़ी" },
  japanese: { en: "Japanese", hi: "जापानी" },
  micStart: { en: "Start listening", hi: "सुनना शुरू करें" },
  micStop: { en: "Stop listening", hi: "सुनना बंद करें" },
  micListening: { en: "Listening… speak or play the lecture near the mic", hi: "सुन रहा है… लेक्चर माइक के पास चलाएँ या बोलें" },
  micTip: { en: "Tip: use earphones so the mic does not hear the Hindi voice.", hi: "सुझाव: ईयरफ़ोन लगाएँ ताकि माइक हिंदी आवाज़ न सुने।" },
  micUnsupported: { en: "Live listening is not available in this browser. Please open VidyaVani in Chrome.", hi: "इस ब्राउज़र में लाइव सुनना उपलब्ध नहीं है। VidyaVani को Chrome में खोलें।" },
  micDenied: { en: "Microphone permission was not given.", hi: "माइक्रोफ़ोन की अनुमति नहीं मिली।" },
  micEmpty: { en: "Hindi lines will appear here as the lecture is heard.", hi: "लेक्चर सुनते ही हिंदी पंक्तियाँ यहाँ दिखेंगी।" },
  savedTitle: { en: "Saved Lectures", hi: "सेव किए गए लेक्चर" },
  savedEmpty: { en: "Every lecture you translate is kept here automatically.", hi: "आप जो भी लेक्चर अनुवाद करेंगे, वह यहाँ अपने-आप सेव होगा।" },
  download: { en: "Download Hindi Notes (.txt)", hi: "हिंदी नोट्स डाउनलोड करें (.txt)" },
  remove: { en: "Delete", hi: "हटाएँ" },
  readNotes: { en: "Read Hindi notes", hi: "हिंदी नोट्स पढ़ें" },
  storageFull: { en: "This device is out of space for saved lectures. Delete an old one.", hi: "सेव लेक्चर के लिए इस डिवाइस में जगह नहीं बची। कोई पुराना हटाएँ।" },
  liveTitle: { en: "Live lecture", hi: "लाइव लेक्चर" },
  srcYoutube: { en: "YouTube", hi: "YouTube" },
  srcText: { en: "Text", hi: "टेक्स्ट" },
  srcMic: { en: "Mic", hi: "माइक" },
} as const;

export type StringKey = keyof typeof STRINGS;

interface LangValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: StringKey, vars?: Record<string, string | number>) => string;
}

const LangContext = createContext<LangValue | null>(null);

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");

  useEffect(() => {
    const stored = window.localStorage.getItem(LANG_STORAGE);
    if (stored === "hi" || stored === "en") setLangState(stored);
  }, []);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    window.localStorage.setItem(LANG_STORAGE, l);
  }, []);

  const t = useCallback(
    (key: StringKey, vars?: Record<string, string | number>) => {
      let s: string = STRINGS[key][lang];
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
      return s;
    },
    [lang],
  );

  return <LangContext.Provider value={{ lang, setLang, t }}>{children}</LangContext.Provider>;
}

export function useLang(): LangValue {
  const value = useContext(LangContext);
  if (!value) throw new Error("useLang must be used inside LangProvider");
  return value;
}
