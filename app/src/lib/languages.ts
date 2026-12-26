export const languages = [
  { code: "en-IN", name: "English", voice: "aparna_en_edtech" },
  { code: "hi-IN", name: "हिन्दी", voice: "ishita_hi_edtech" },
  { code: "bn-IN", name: "বাংলা", voice: "roopa_bn_conversational" },
  { code: "gu-IN", name: "ગુજરાતી", voice: "pooja_gu_conversational" },
  { code: "kn-IN", name: "ಕನ್ನಡ", voice: "suchitra_kn_narration" },
  { code: "ml-IN", name: "മലയാളം", voice: "sreejith_ml_customer" },
  { code: "mr-IN", name: "मराठी", voice: "mrunal_mr_narration" },
  { code: "od-IN", name: "ଓଡ଼ିଆ", voice: "ipsita_or_customer" },
  { code: "pa-IN", name: "ਪੰਜਾਬੀ", voice: "harpreet_pa_narration" },
  { code: "ta-IN", name: "தமிழ்", voice: "gokul_ta_narration" },
  { code: "te-IN", name: "తెలుగు", voice: "kavitha_te_narration" },
] as const;

export type LanguageCode = (typeof languages)[number]["code"];
