/** Languages a video can be dubbed into. `bcp` picks the device voice; `sample` is read by "Listen sample". */
export const LANGUAGES = [
  { code: "hi", bcp: "hi-IN", name: "Hindi", native: "हिंदी", sample: "नमस्ते! मैं आपका लेक्चर इसी आवाज़ में सुनाऊँगी।" },
  { code: "en", bcp: "en-US", name: "English", native: "English", sample: "Hello! This is how I will read your lecture aloud." },
  { code: "es", bcp: "es-ES", name: "Spanish", native: "Español", sample: "¡Hola! Así es como leeré tu clase en voz alta." },
  { code: "ja", bcp: "ja-JP", name: "Japanese", native: "日本語", sample: "こんにちは。この声で講義を読み上げます。" },
  { code: "fr", bcp: "fr-FR", name: "French", native: "Français", sample: "Bonjour ! Voici comment je lirai votre cours à voix haute." },
  { code: "de", bcp: "de-DE", name: "German", native: "Deutsch", sample: "Hallo! So werde ich Ihre Vorlesung vorlesen." },
  { code: "pt", bcp: "pt-BR", name: "Portuguese", native: "Português", sample: "Olá! É assim que vou ler a sua aula em voz alta." },
  { code: "ar", bcp: "ar-SA", name: "Arabic", native: "العربية", sample: "مرحباً! هكذا سأقرأ محاضرتك بصوت عالٍ." },
  { code: "bn", bcp: "bn-IN", name: "Bengali", native: "বাংলা", sample: "নমস্কার! আমি এই কণ্ঠে আপনার লেকচার পড়ে শোনাব।" },
  { code: "ta", bcp: "ta-IN", name: "Tamil", native: "தமிழ்", sample: "வணக்கம்! இந்தக் குரலில் உங்கள் பாடத்தைப் படிப்பேன்." },
  { code: "te", bcp: "te-IN", name: "Telugu", native: "తెలుగు", sample: "నమస్కారం! ఈ స్వరంలో మీ పాఠాన్ని చదువుతాను." },
  { code: "mr", bcp: "mr-IN", name: "Marathi", native: "मराठी", sample: "नमस्कार! मी याच आवाजात तुमचे लेक्चर वाचून दाखवेन." },
  { code: "ur", bcp: "ur-PK", name: "Urdu", native: "اردو", sample: "السلام علیکم! میں اسی آواز میں آپ کا لیکچر سناؤں گی۔" },
  { code: "zh", bcp: "zh-CN", name: "Chinese", native: "中文", sample: "你好！我会用这个声音朗读你的课程。" },
  { code: "ko", bcp: "ko-KR", name: "Korean", native: "한국어", sample: "안녕하세요! 이 목소리로 강의를 읽어 드리겠습니다." },
  { code: "ru", bcp: "ru-RU", name: "Russian", native: "Русский", sample: "Здравствуйте! Так я буду читать вашу лекцию вслух." },
] as const;

export type LangCode = (typeof LANGUAGES)[number]["code"];
export const LANG_CODES = LANGUAGES.map((l) => l.code) as [LangCode, ...LangCode[]];

export function language(code: string) {
  return LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0];
}

export const PREMIUM_VOICES = ["Puck", "Kore", "Aoede", "Charon", "Fenrir"] as const;
export type PremiumVoice = (typeof PREMIUM_VOICES)[number];
