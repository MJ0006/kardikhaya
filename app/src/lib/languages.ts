// you: the polite word. When a prompt only said "polite", some Hindi calls said तुम, which is for friends and children.
// english: the name that Sarvam's voice agents know.
// letters: the alphabet, without the two full stops that many Indian languages share.
export const languages = [
  { code: "en-IN", name: "English", english: "English", you: "you", voice: "aparna_en_edtech", letters: "" },
  { code: "hi-IN", name: "हिन्दी", english: "Hindi", you: "आप", voice: "ishita_hi_edtech", letters: "\u0900-\u0963\u0966-\u097F" },
  { code: "bn-IN", name: "বাংলা", english: "Bengali", you: "আপনি", voice: "roopa_bn_conversational", letters: "\u0980-\u09FF" },
  { code: "gu-IN", name: "ગુજરાતી", english: "Gujarati", you: "તમે", voice: "pooja_gu_conversational", letters: "\u0A80-\u0AFF" },
  { code: "kn-IN", name: "ಕನ್ನಡ", english: "Kannada", you: "ನೀವು", voice: "suchitra_kn_narration", letters: "\u0C80-\u0CFF" },
  { code: "ml-IN", name: "മലയാളം", english: "Malayalam", you: "നിങ്ങൾ", voice: "sreejith_ml_customer", letters: "\u0D00-\u0D7F" },
  { code: "mr-IN", name: "मराठी", english: "Marathi", you: "तुम्ही", voice: "mrunal_mr_narration", letters: "\u0900-\u0963\u0966-\u097F" },
  { code: "od-IN", name: "ଓଡ଼ିଆ", english: "Odia", you: "ଆପଣ", voice: "ipsita_or_customer", letters: "\u0B00-\u0B7F" },
  { code: "pa-IN", name: "ਪੰਜਾਬੀ", english: "Punjabi", you: "ਤੁਸੀਂ", voice: "harpreet_pa_narration", letters: "\u0A00-\u0A7F" },
  { code: "ta-IN", name: "தமிழ்", english: "Tamil", you: "நீங்கள்", voice: "gokul_ta_narration", letters: "\u0B80-\u0BFF" },
  { code: "te-IN", name: "తెలుగు", english: "Telugu", you: "మీరు", voice: "kavitha_te_narration", letters: "\u0C00-\u0C7F" },
] as const;

export type LanguageCode = (typeof languages)[number]["code"];

// For the lang attribute, so that a screen reader takes the right voice. Sarvam calls Odia "od", browsers call it "or".
export const htmlLang = (code: string) => code.replace(/^od-/, "or-");

// Who writes without capital letters gets questions and lessons without them.
export const capitals = (text: string) =>
  text.replace(/(^|[.!?]\s+)([a-z])/g, (_, before, letter) => before + letter.toUpperCase());

// Does this text have letters of its own language? Always so for English.
export function hasOwnLetters(languageName: string, text: string): boolean {
  const own = languages.find((l) => l.name === languageName)?.letters;
  return !own || new RegExp(`[${own}]`).test(text);
}

// Are there letters of another Indian language in this text?
export function hasOtherLetters(languageName: string, text: string): boolean {
  const own = languages.find((l) => l.name === languageName)?.letters;
  return languages.some(
    ({ letters }) => letters !== "" && letters !== own && new RegExp(`[${letters}]`).test(text),
  );
}
