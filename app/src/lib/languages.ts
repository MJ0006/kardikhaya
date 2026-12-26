// you: the polite word. When a prompt only said "polite", some Hindi calls said तुम, which is for friends and children.
export const languages = [
  { code: "en-IN", name: "English", you: "you", voice: "aparna_en_edtech" },
  { code: "hi-IN", name: "हिन्दी", you: "आप", voice: "ishita_hi_edtech" },
  { code: "bn-IN", name: "বাংলা", you: "আপনি", voice: "roopa_bn_conversational" },
  { code: "gu-IN", name: "ગુજરાતી", you: "તમે", voice: "pooja_gu_conversational" },
  { code: "kn-IN", name: "ಕನ್ನಡ", you: "ನೀವು", voice: "suchitra_kn_narration" },
  { code: "ml-IN", name: "മലയാളം", you: "നിങ്ങൾ", voice: "sreejith_ml_customer" },
  { code: "mr-IN", name: "मराठी", you: "तुम्ही", voice: "mrunal_mr_narration" },
  { code: "od-IN", name: "ଓଡ଼ିଆ", you: "ଆପଣ", voice: "ipsita_or_customer" },
  { code: "pa-IN", name: "ਪੰਜਾਬੀ", you: "ਤੁਸੀਂ", voice: "harpreet_pa_narration" },
  { code: "ta-IN", name: "தமிழ்", you: "நீங்கள்", voice: "gokul_ta_narration" },
  { code: "te-IN", name: "తెలుగు", you: "మీరు", voice: "kavitha_te_narration" },
] as const;

export type LanguageCode = (typeof languages)[number]["code"];
