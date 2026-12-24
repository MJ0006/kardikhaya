export const languages = [
  { code: "en-IN", name: "English", dictate: "en-IN", voice: "aparna_en_edtech" },
  { code: "hi-IN", name: "हिन्दी", dictate: "hi-IN", voice: "ishita_hi_edtech" },
  { code: "bn-IN", name: "বাংলা", dictate: "bn-IN", voice: "roopa_bn_conversational" },
  { code: "gu-IN", name: "ગુજરાતી", dictate: "gu-IN", voice: "pooja_gu_conversational" },
  { code: "kn-IN", name: "ಕನ್ನಡ", dictate: "kn-IN", voice: "suchitra_kn_narration" },
  { code: "ml-IN", name: "മലയാളം", dictate: "ml-IN", voice: "sreejith_ml_customer" },
  { code: "mr-IN", name: "मराठी", dictate: "mr-IN", voice: "mrunal_mr_narration" },
  { code: "od-IN", name: "ଓଡ଼ିଆ", dictate: "or-IN", voice: "ipsita_or_customer" },
  { code: "pa-IN", name: "ਪੰਜਾਬੀ", dictate: "pa-IN", voice: "harpreet_pa_narration" },
  { code: "ta-IN", name: "தமிழ்", dictate: "ta-IN", voice: "gokul_ta_narration" },
  { code: "te-IN", name: "తెలుగు", dictate: "te-IN", voice: "kavitha_te_narration" },
] as const;

export type LanguageCode = (typeof languages)[number]["code"];
