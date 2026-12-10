import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { LANG_STORAGE } from "./saved";

export type Lang = "en" | "hi";

const STRINGS = {
  tagline: { en: "Any English or Japanese lecture, in clear Hindi voice.", hi: "कोई भी अंग्रेज़ी या जापानी लेक्चर, साफ़ हिंदी आवाज़ में।" },
  free: { en: "Free for students · no coins, no limits", hi: "विद्यार्थियों के लिए मुफ़्त · कोई कॉइन नहीं, कोई सीमा नहीं" },
  keyLabel: { en: "Supadata API Key (optional)", hi: "Supadata API Key (वैकल्पिक)" },
  keyPlaceholder: { en: "Paste your key here", hi: "अपनी कुंजी यहाँ चिपकाएँ" },
  save: { en: "Save", hi: "सेव करें" },
  saved: { en: "Saved on this device", hi: "इस डिवाइस पर सेव हो गई" },
  keyHelp: { en: "Not required. Used only when a video's words cannot be read automatically. Get a key at supadata.ai", hi: "ज़रूरी नहीं। सिर्फ़ तब काम आती है जब वीडियो के शब्द अपने-आप न मिलें। कुंजी supadata.ai से लें" },
  pasteOffer: { en: "This video's words could not be read automatically. Paste them below and it will play right away.", hi: "इस वीडियो के शब्द अपने-आप नहीं पढ़े जा सके। नीचे शब्द चिपकाएँ, वीडियो तुरंत चलेगा।" },
  pasteLabel: { en: "Paste Transcript / Manual Text", hi: "ट्रांसक्रिप्ट / टेक्स्ट ख़ुद चिपकाएँ" },
  pastePlaceholder: { en: "Paste the video's transcript or lecture text here…", hi: "वीडियो का ट्रांसक्रिप्ट या लेक्चर का टेक्स्ट यहाँ चिपकाएँ…" },
  pasteHelp: { en: "On YouTube, open the description, tap \"Show transcript\", then copy and paste it here. Time marks like 1:05 keep the voice in step with the video.", hi: "YouTube पर विवरण खोलें, \"Show transcript\" दबाएँ, फिर कॉपी करके यहाँ चिपकाएँ। 1:05 जैसे समय के निशान आवाज़ को वीडियो के साथ रखते हैं।" },
  tabYoutube: { en: "Video or Page Link", hi: "वीडियो या पेज का लिंक" },
  linkBlocked: { en: "This link could not be read. It may be private, blocked or need a login. Paste its words below, or tap \"Upload a file\" and add the video yourself.", hi: "यह लिंक पढ़ा नहीं जा सका। हो सकता है यह प्राइवेट हो, ब्लॉक हो या लॉग-इन माँगता हो। नीचे इसके शब्द चिपकाएँ, या \"फ़ाइल अपलोड करें\" दबाकर वीडियो ख़ुद जोड़ें।" },
  readingAloud: { en: "This link has no video to show here, so its words are read aloud.", hi: "इस लिंक का वीडियो यहाँ नहीं दिखाया जा सकता, इसलिए इसके शब्द पढ़कर सुनाए जा रहे हैं।" },
  textPlay: { en: "Play", hi: "चलाएँ" },
  textPause: { en: "Pause", hi: "रोकें" },
  tabText: { en: "Paste Lecture Text", hi: "लेक्चर टेक्स्ट चिपकाएँ" },
  tabMic: { en: "Live Audio Mic Listen", hi: "लाइव माइक से सुनें" },
  linkPlaceholder: { en: "YouTube, Reel, video file or web page link", hi: "YouTube, Reel, वीडियो फ़ाइल या वेब पेज का लिंक" },
  translatePlay: { en: "Translate & Play in Hindi", hi: "अनुवाद करें और हिंदी में चलाएँ" },
  stop: { en: "Stop", hi: "रोकें" },
  needKey: { en: "This video is new here. Save your Supadata API Key in Settings (⚙️) first.", hi: "यह वीडियो यहाँ नया है। पहले सेटिंग्स (⚙️) में अपनी Supadata API Key सेव करें।" },
  badLink: { en: "This does not look like a web link.", hi: "यह वेब लिंक नहीं लग रहा।" },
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
  signIn: { en: "Sign in", hi: "साइन इन" },
  signUp: { en: "Create account", hi: "खाता बनाएँ" },
  signOut: { en: "Sign out", hi: "साइन आउट" },
  myLibrary: { en: "My Library", hi: "मेरी लाइब्रेरी" },
  email: { en: "Email", hi: "ईमेल" },
  password: { en: "Password", hi: "पासवर्ड" },
  yourName: { en: "Your name", hi: "आपका नाम" },
  continueGoogle: { en: "Continue with Google", hi: "Google से जारी रखें" },
  or: { en: "or", hi: "या" },
  forgot: { en: "Forgot password?", hi: "पासवर्ड भूल गए?" },
  sendReset: { en: "Send reset link", hi: "रीसेट लिंक भेजें" },
  resetSent: { en: "If this email has an account, a reset link is on its way.", hi: "अगर इस ईमेल से खाता है, तो रीसेट लिंक भेज दिया गया है।" },
  checkEmail: { en: "Check your email and open the link to confirm your account.", hi: "अपना ईमेल देखें और खाता पक्का करने के लिए लिंक खोलें।" },
  authError: { en: "Could not sign in. Check your email and password.", hi: "साइन इन नहीं हो पाया। ईमेल और पासवर्ड जाँचें।" },
  authFailed: { en: "Something went wrong. Please try again.", hi: "कुछ गड़बड़ हुई। फिर कोशिश करें।" },
  passwordShort: { en: "Password needs at least 8 characters.", hi: "पासवर्ड में कम से कम 8 अक्षर होने चाहिए।" },
  newPassword: { en: "New password", hi: "नया पासवर्ड" },
  setPassword: { en: "Save new password", hi: "नया पासवर्ड सेव करें" },
  resetNeedLink: { en: "Open the reset link from your email to set a new password.", hi: "नया पासवर्ड रखने के लिए अपने ईमेल का रीसेट लिंक खोलें।" },
  authIntro: { en: "Sign in to upload videos and keep your library.", hi: "वीडियो अपलोड करने और अपनी लाइब्रेरी रखने के लिए साइन इन करें।" },
  backHome: { en: "Back to home", hi: "होम पर वापस" },
  tabVideos: { en: "Videos", hi: "वीडियो" },
  tabShorts: { en: "Shorts", hi: "शॉर्ट्स" },
  tabSavedTr: { en: "Saved translations", hi: "सेव अनुवाद" },
  libEmptyVideos: { en: "Videos you translate while signed in appear here.", hi: "साइन इन रहते हुए अनुवाद किए गए वीडियो यहाँ दिखेंगे।" },
  libEmptyShorts: { en: "Shorts you translate while signed in appear here.", hi: "साइन इन रहते हुए अनुवाद किए गए शॉर्ट्स यहाँ दिखेंगे।" },
  open: { en: "Open", hi: "खोलें" },
  profile: { en: "Profile", hi: "प्रोफ़ाइल" },
  changePhoto: { en: "Change photo", hi: "फ़ोटो बदलें" },
  photoTooBig: { en: "The photo must be an image under 2 MB.", hi: "फ़ोटो 2 MB से छोटी तस्वीर होनी चाहिए।" },
  profileSaved: { en: "Saved", hi: "सेव हो गया" },
  libNeedSignIn: { en: "Sign in to see your library.", hi: "अपनी लाइब्रेरी देखने के लिए साइन इन करें।" },
  libFailed: { en: "Your library could not be loaded. Please try again.", hi: "आपकी लाइब्रेरी नहीं खुल पाई। फिर कोशिश करें।" },
  tabStudio: { en: "Video & Shorts", hi: "वीडियो और शॉर्ट्स" },
  srcLink: { en: "Paste a link", hi: "लिंक चिपकाएँ" },
  srcUpload: { en: "Upload a file", hi: "फ़ाइल अपलोड करें" },
  chooseFile: { en: "Choose a video (MP4, MOV, WebM · up to 50 MB)", hi: "वीडियो चुनें (MP4, MOV, WebM · 50 MB तक)" },
  savedUpload: { en: "Uploaded: {name}", hi: "अपलोड किया हुआ: {name}" },
  kindVideo: { en: "Full video", hi: "पूरा वीडियो" },
  kindShort: { en: "Short (vertical)", hi: "शॉर्ट (खड़ा)" },
  targetLang: { en: "Translate into", hi: "किस भाषा में" },
  translatePlayIn: { en: "Translate & Play in {lang}", hi: "अनुवाद करें और {lang} में चलाएँ" },
  needSignIn: { en: "Sign in to upload a video.", hi: "वीडियो अपलोड करने के लिए साइन इन करें।" },
  uploading: { en: "Uploading your video…", hi: "आपका वीडियो अपलोड हो रहा है…" },
  errUpload: { en: "The upload failed. Please try again.", hi: "अपलोड नहीं हो पाया। फिर कोशिश करें।" },
  errTooBig: { en: "Choose a video file under 50 MB.", hi: "50 MB से छोटी वीडियो फ़ाइल चुनें।" },
  errPlay: { en: "This video could not be played.", hi: "यह वीडियो नहीं चल पाया।" },
  originalAudio: { en: "Original sound", hi: "मूल आवाज़" },
  speed: { en: "Speed", hi: "गति" },
  subOriginal: { en: "Original", hi: "मूल" },
  subTranslated: { en: "Translation", hi: "अनुवाद" },
  waitingDub: { en: "Preparing the voice…", hi: "आवाज़ तैयार हो रही है…" },
  fromCache: { en: "Loaded instantly from saved translations", hi: "सेव अनुवाद से तुरंत खुल गया" },
  voiceTitle: { en: "Voice", hi: "आवाज़" },
  voiceFree: { en: "Free voices", hi: "मुफ़्त आवाज़ें" },
  voicePremium: { en: "Premium Gemini voices", hi: "प्रीमियम Gemini आवाज़ें" },
  voiceFreeHelp: { en: "Unlimited. These are the voices on this device.", hi: "असीमित। ये इसी डिवाइस की आवाज़ें हैं।" },
  voiceDefault: { en: "Device default", hi: "डिवाइस की सामान्य आवाज़" },
  voiceNone: { en: "This device has no voice for this language, so it will use its default voice.", hi: "इस डिवाइस में इस भाषा की आवाज़ नहीं है, इसलिए सामान्य आवाज़ चलेगी।" },
  listenSample: { en: "Listen Sample", hi: "नमूना सुनें" },
  inUse: { en: "In use", hi: "चालू" },
  geminiKeyLabel: { en: "Gemini API Key", hi: "Gemini API Key (कुंजी)" },
  geminiHelp: { en: "Needed for premium voices. Kept on this device. Get a key at aistudio.google.com", hi: "प्रीमियम आवाज़ों के लिए ज़रूरी। इसी डिवाइस पर रहती है। कुंजी aistudio.google.com से लें" },
  voiceNeedKey: { en: "Save your Gemini API Key to hear this premium voice. The free voice is used for now.", hi: "यह प्रीमियम आवाज़ सुनने के लिए अपनी Gemini API Key सेव करें। अभी मुफ़्त आवाज़ चल रही है।" },
  voiceBadKey: { en: "Gemini did not accept this key. The free voice is used for now.", hi: "Gemini ने यह कुंजी स्वीकार नहीं की। अभी मुफ़्त आवाज़ चल रही है।" },
  voiceLimit: { en: "Your Gemini key has reached its limit. The free voice is used for now.", hi: "आपकी Gemini कुंजी की सीमा पूरी हो गई। अभी मुफ़्त आवाज़ चल रही है।" },
  voiceFailed: { en: "The premium voice could not be made. The free voice is used for now.", hi: "प्रीमियम आवाज़ नहीं बन पाई। अभी मुफ़्त आवाज़ चल रही है।" },
  downloadAudio: { en: "Download dubbed audio (.wav)", hi: "डब की हुई आवाज़ डाउनलोड करें (.wav)" },
  downloadNeedsPremium: { en: "Audio download works with a premium voice, once the whole video is translated.", hi: "आवाज़ डाउनलोड प्रीमियम आवाज़ के साथ चलता है, पूरा वीडियो अनुवाद होने के बाद।" },
  downloadingAudio: { en: "Preparing audio {done} of {total}…", hi: "आवाज़ तैयार हो रही है: {total} में से {done}…" },
  searchPlaceholder: { en: "Search videos & creators", hi: "वीडियो और क्रिएटर खोजें" },
  search: { en: "Search", hi: "खोजें" },
  exploreTitle: { en: "Explore Videos & Shorts", hi: "वीडियो और शॉर्ट्स देखें" },
  exploreAll: { en: "All", hi: "सभी" },
  exploreEmpty: { en: "No public videos yet. Choose Public when you translate a video to share it here.", hi: "अभी कोई सार्वजनिक वीडियो नहीं है। वीडियो अनुवाद करते समय सार्वजनिक चुनें, तो वह यहाँ दिखेगा।" },
  exploreNoMatch: { en: "Nothing matches “{q}”.", hi: "“{q}” से कुछ नहीं मिला।" },
  exploreFailed: { en: "The gallery could not be loaded. Please try again.", hi: "गैलरी नहीं खुल पाई। फिर कोशिश करें।" },
  creatorUnknown: { en: "VidyaVani creator", hi: "VidyaVani क्रिएटर" },
  visLabel: { en: "Who can see this", hi: "यह कौन देख सकता है" },
  visPublic: { en: "Public (Visible to everyone)", hi: "सार्वजनिक (सबको दिखेगा)" },
  visPrivate: { en: "Private (Only me)", hi: "निजी (सिर्फ़ मैं)" },
  visPublicShort: { en: "Public", hi: "सार्वजनिक" },
  visPrivateShort: { en: "Private", hi: "निजी" },
  sharedVideo: { en: "Shared video: {name}", hi: "साझा किया गया वीडियो: {name}" },
  settings: { en: "Settings", hi: "सेटिंग्स" },
  settingsIntro: { en: "Voices, playback and keys. Everything is kept on this device.", hi: "आवाज़ें, प्लेबैक और कुंजियाँ। सब कुछ इसी डिवाइस पर रहता है।" },
  playback: { en: "Playback", hi: "प्लेबैक" },
  moreTools: { en: "More tools", hi: "और टूल" },
  toolsIntro: { en: "Paste lecture text, listen with the live mic, and open your saved lectures.", hi: "लेक्चर टेक्स्ट चिपकाएँ, लाइव माइक से सुनें, और अपने सेव लेक्चर खोलें।" },
  toolsOpen: { en: "Open more tools", hi: "और टूल खोलें" },
  geminiOnHome: { en: "Premium voices use your Gemini API Key. Save it in the Gemini box on the home screen.", hi: "प्रीमियम आवाज़ें आपकी Gemini API Key से चलती हैं। इसे होम स्क्रीन के Gemini बॉक्स में सेव करें।" },
  srcVideo: { en: "Video", hi: "वीडियो" },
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
