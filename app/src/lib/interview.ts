import type { LanguageCode } from "./languages";

export type Round = "basics" | "depth" | "open" | "weak" | "direction";

export type Answer = {
  n: number;
  round: Round;
  topic: string | null;
  level: number | null;
  question: string;
  answer: string | null;
  notes: string | null;
  skipped: boolean;
  depth: number | null;
  // The number of the question that this one follows up on.
  follows?: number | null;
};

// Links and files of their own stand next to the answers, from this number on. No question gets such a number.
export const FIRST_MATERIAL = 1001;
export const isMaterial = ({ n }: Pick<Answer, "n">) => n >= FIRST_MATERIAL;

export type NextQuestion = {
  round: Round;
  topic: string | null;
  level: number | null;
  index: number;
  follows?: number;
};

export type Question = {
  n: number;
  round: Round;
  topic: string | null;
  level: number | null;
  question: string;
  follows: number | null;
};

export const fixedQuestions: Record<
  "basics" | "open" | "direction",
  Record<LanguageCode, string[]>
> = {
  basics: {
    "en-IN": [
      "Who are you, and what field are you in?",
      "What do you know well?",
      "What do you not know yet, or struggle with?",
      "Which topics interest you?",
    ],
    "hi-IN": [
      "आप कौन हैं, और आप किस काम या फील्ड में हैं?",
      "ऐसी कौन सी चीज़ें हैं जो आपको अच्छे से आती हैं?",
      "अभी क्या है जो आपको नहीं आता, या जिसमें आपको दिक्कत होती है?",
      "किन विषयों में आपकी ज़्यादा दिलचस्पी है?",
    ],
    "bn-IN": [
      "আপনি কে, আর আপনি কোন কাজে বা ফিল্ডে আছেন?",
      "আপনি কোন কাজগুলো বেশ ভালোভাবে জানেন?",
      "এখনও কোন জিনিসটা আপনার জানা নেই, বা করতে গিয়ে অসুবিধা হয়?",
      "কোন কোন বিষয়ে আপনার আগ্রহ আছে?",
    ],
    "gu-IN": [
      "તમે કોણ છો, અને તમે કયા કામ કે ફિલ્ડમાં છો?",
      "એવી કઈ બાબતો છે જે તમને સારી રીતે આવડે છે?",
      "અત્યારે એવું શું છે જે તમને નથી આવડતું, કે જેમાં તમને મુશ્કેલી પડે છે?",
      "કયા વિષયોમાં તમને વધારે રસ છે?",
    ],
    "kn-IN": [
      "ನೀವು ಯಾರು, ಮತ್ತು ನೀವು ಯಾವ ಕೆಲಸ ಅಥವಾ ಕ್ಷೇತ್ರದಲ್ಲಿ ಇದ್ದೀರಿ?",
      "ನಿಮಗೆ ಯಾವ ವಿಷಯಗಳು ಚೆನ್ನಾಗಿ ಬರುತ್ತವೆ?",
      "ನಿಮಗೆ ಇನ್ನೂ ಏನು ಗೊತ್ತಿಲ್ಲ, ಅಥವಾ ಯಾವುದರಲ್ಲಿ ಕಷ್ಟ ಆಗುತ್ತದೆ?",
      "ನಿಮಗೆ ಯಾವ ವಿಷಯಗಳಲ್ಲಿ ಆಸಕ್ತಿ ಇದೆ?",
    ],
    "ml-IN": [
      "നിങ്ങൾ ആരാണ്, ഏത് മേഖലയിലാണ് നിങ്ങൾ ജോലി ചെയ്യുന്നത്?",
      "നിങ്ങൾക്ക് നന്നായി അറിയാവുന്ന കാര്യങ്ങൾ എന്തൊക്കെയാണ്?",
      "നിങ്ങൾക്ക് ഇനിയും അറിയാത്തതോ, ചെയ്യാൻ ബുദ്ധിമുട്ടുള്ളതോ ആയ കാര്യങ്ങൾ എന്താണ്?",
      "ഏതൊക്കെ വിഷയങ്ങളിലാണ് നിങ്ങൾക്ക് താൽപ്പര്യമുള്ളത്?",
    ],
    "mr-IN": [
      "तुम्ही कोण आहात, आणि तुम्ही कोणत्या कामात किंवा क्षेत्रात आहात?",
      "तुम्हाला कोणत्या गोष्टी चांगल्या जमतात?",
      "तुम्हाला अजून काय येत नाही, किंवा कशात अडचण येते?",
      "कोणत्या विषयांमध्ये तुम्हाला जास्त रस आहे?",
    ],
    "od-IN": [
      "ଆପଣ କିଏ, ଆଉ ଆପଣ କେଉଁ କାମ ବା ଫିଲ୍ଡରେ ଅଛନ୍ତି?",
      "ଆପଣ କେଉଁ କଥାଗୁଡ଼ିକ ଭଲ ଭାବରେ ଜାଣନ୍ତି?",
      "ଏବେ ବି ଆପଣ କ'ଣ ଜାଣିନାହାନ୍ତି, ବା କେଉଁଥିରେ ଆପଣଙ୍କୁ ଅସୁବିଧା ହୁଏ?",
      "କେଉଁ କେଉଁ ବିଷୟରେ ଆପଣଙ୍କର ଆଗ୍ରହ ଅଛି?",
    ],
    "pa-IN": [
      "ਤੁਸੀਂ ਕੌਣ ਹੋ, ਅਤੇ ਤੁਸੀਂ ਕਿਸ ਕੰਮ ਜਾਂ ਫੀਲਡ ਵਿੱਚ ਹੋ?",
      "ਤੁਹਾਨੂੰ ਕਿਹੜੀਆਂ ਚੀਜ਼ਾਂ ਚੰਗੀ ਤਰ੍ਹਾਂ ਆਉਂਦੀਆਂ ਹਨ?",
      "ਹਾਲੇ ਅਜਿਹਾ ਕੀ ਹੈ ਜੋ ਤੁਹਾਨੂੰ ਨਹੀਂ ਆਉਂਦਾ, ਜਾਂ ਜਿਸ ਵਿੱਚ ਤੁਹਾਨੂੰ ਮੁਸ਼ਕਲ ਆਉਂਦੀ ਹੈ?",
      "ਕਿਹੜੇ ਵਿਸ਼ਿਆਂ ਵਿੱਚ ਤੁਹਾਡੀ ਜ਼ਿਆਦਾ ਦਿਲਚਸਪੀ ਹੈ?",
    ],
    "ta-IN": [
      "நீங்கள் யார், எந்த துறையில் வேலை செய்கிறீர்கள்?",
      "உங்களுக்கு நன்றாகத் தெரிந்த விஷயங்கள் என்னென்ன?",
      "இன்னும் உங்களுக்குத் தெரியாதது, அல்லது செய்வதில் சிரமமாக இருப்பது எது?",
      "எந்தெந்த விஷயங்களில் உங்களுக்கு ஆர்வம் இருக்கிறது?",
    ],
    "te-IN": [
      "మీరు ఎవరు, ఏ పని లేదా ఫీల్డ్‌లో ఉన్నారు?",
      "మీకు బాగా తెలిసిన విషయాలు ఏంటి?",
      "మీకు ఇంకా తెలియనిది, లేదా చేయడానికి ఇబ్బందిగా ఉండేది ఏమిటి?",
      "ఏ విషయాలపై మీకు ఆసక్తి ఉంది?",
    ],
  },
  open: {
    "en-IN": [
      "Tell me about the work you have done so far: jobs, things you made, help for family or friends, and what you never finished.",
    ],
    "hi-IN": [
      "अब तक आपने जो भी काम किया है, उसके बारे में बताइए: नौकरी, खुद बनाई हुई चीज़ें, घरवालों या दोस्तों की मदद, और जो काम अधूरा रह गया।",
    ],
    "bn-IN": [
      "এখন পর্যন্ত আপনি যা যা কাজ করেছেন, তার কথা বলুন: চাকরি, নিজের হাতে বানানো জিনিস, বাড়ির লোক বা বন্ধুদের সাহায্য, আর যে কাজ শেষ করা হয়নি।",
    ],
    "gu-IN": [
      "અત્યાર સુધી તમે કરેલા કામ વિશે કહો: નોકરી, જાતે બનાવેલી વસ્તુઓ, ઘરના લોકો કે મિત્રોને કરેલી મદદ, અને જે કામ અધૂરું રહી ગયું.",
    ],
    "kn-IN": [
      "ಇದುವರೆಗೆ ನೀವು ಮಾಡಿರುವ ಕೆಲಸಗಳ ಬಗ್ಗೆ ಹೇಳಿ: ಉದ್ಯೋಗಗಳು, ನೀವೇ ತಯಾರಿಸಿದ ವಸ್ತುಗಳು, ಮನೆಯವರಿಗೆ ಅಥವಾ ಸ್ನೇಹಿತರಿಗೆ ಮಾಡಿದ ಸಹಾಯ, ಮತ್ತು ಅರ್ಧಕ್ಕೆ ನಿಲ್ಲಿಸಿದ ಕೆಲಸಗಳು.",
    ],
    "ml-IN": [
      "ഇതുവരെ നിങ്ങൾ ചെയ്ത കാര്യങ്ങളെക്കുറിച്ച് പറയൂ: ജോലികൾ, സ്വന്തമായി ഉണ്ടാക്കിയ സാധനങ്ങൾ, വീട്ടുകാർക്കോ കൂട്ടുകാർക്കോ ചെയ്ത സഹായം, പിന്നെ പാതിവഴിയിൽ നിർത്തിയ കാര്യങ്ങളും.",
    ],
    "mr-IN": [
      "आतापर्यंत तुम्ही केलेल्या कामाबद्दल सांगा: नोकरी, स्वतः बनवलेल्या गोष्टी, घरच्यांना किंवा मित्रांना केलेली मदत, आणि जे काम अर्धवट राहिलं ते.",
    ],
    "od-IN": [
      "ଏପର୍ଯ୍ୟନ୍ତ ଆପଣ କରିଥିବା କାମ ବିଷୟରେ କୁହନ୍ତୁ: ଚାକିରି, ନିଜେ ତିଆରି କରିଥିବା ଜିନିଷ, ଘରଲୋକ କିମ୍ବା ସାଙ୍ଗମାନଙ୍କୁ କରିଥିବା ସାହାଯ୍ୟ, ଆଉ ଯେଉଁ କାମ ଅଧା ରହିଗଲା।",
    ],
    "pa-IN": [
      "ਹੁਣ ਤੱਕ ਤੁਸੀਂ ਜੋ ਵੀ ਕੰਮ ਕੀਤਾ ਹੈ, ਉਸ ਬਾਰੇ ਦੱਸੋ: ਨੌਕਰੀ, ਆਪਣੇ ਹੱਥੀਂ ਬਣਾਈਆਂ ਚੀਜ਼ਾਂ, ਘਰਦਿਆਂ ਜਾਂ ਦੋਸਤਾਂ ਦੀ ਮਦਦ, ਅਤੇ ਜੋ ਕੰਮ ਅਧੂਰਾ ਰਹਿ ਗਿਆ।",
    ],
    "ta-IN": [
      "இதுவரை நீங்கள் செய்த வேலைகளைப் பற்றி சொல்லுங்கள்: பார்த்த வேலைகள், நீங்களே செய்த பொருட்கள், குடும்பத்தினருக்கோ நண்பர்களுக்கோ செய்த உதவி, பாதியில் நிறுத்திய வேலைகளும்.",
    ],
    "te-IN": [
      "మీరు ఇప్పటివరకు చేసిన పనుల గురించి చెప్పండి: ఉద్యోగాలు, మీరు తయారు చేసినవి, ఇంట్లో వాళ్లకి లేదా స్నేహితులకి చేసిన సాయం, మధ్యలో ఆపేసినవి కూడా.",
    ],
  },
  direction: {
    "en-IN": [
      "What else do you want to learn and do?",
      "Should people know you by your own name, by the name of a business, or both? And what should they know you for?",
      "Who would you like to help?",
      "What changed your own life the most?",
    ],
    "hi-IN": [
      "आप आगे और क्या सीखना और करना चाहते हैं?",
      "आप क्या चाहते हैं: लोग आपको आपके अपने नाम से जानें, किसी बिज़नेस के नाम से, या दोनों से? और किस काम के लिए जानें?",
      "आप किन लोगों की मदद करना चाहते हैं?",
      "आपकी अपनी ज़िंदगी में सबसे बड़ा बदलाव किस चीज़ से आया?",
    ],
    "bn-IN": [
      "আপনি আর কী কী শিখতে এবং করতে চান?",
      "আপনি কী চান: লোকে আপনাকে আপনার নিজের নামে চিনুক, কোনো ব্যবসার নামে, নাকি দুটোতেই? আর কোন কাজের জন্য চিনুক?",
      "আপনি কাদের সাহায্য করতে চান?",
      "আপনার নিজের জীবনে সবচেয়ে বড় বদল কী এনেছে?",
    ],
    "gu-IN": [
      "તમે આગળ બીજું શું શીખવા અને કરવા માંગો છો?",
      "તમે શું ઇચ્છો છો: લોકો તમને તમારા પોતાના નામથી ઓળખે, કોઈ ધંધાના નામથી, કે બંનેથી? અને કયા કામ માટે ઓળખે?",
      "તમે કોની મદદ કરવા માંગો છો?",
      "તમારા પોતાના જીવનમાં સૌથી મોટો બદલાવ શેનાથી આવ્યો?",
    ],
    "kn-IN": [
      "ನೀವು ಇನ್ನೂ ಏನನ್ನು ಕಲಿಯಲು ಮತ್ತು ಮಾಡಲು ಬಯಸುತ್ತೀರಿ?",
      "ಜನ ನಿಮ್ಮನ್ನು ನಿಮ್ಮ ಸ್ವಂತ ಹೆಸರಿನಿಂದ ಗುರುತಿಸಬೇಕೇ, ಒಂದು ಬಿಸಿನೆಸ್ ಹೆಸರಿನಿಂದಲೇ, ಅಥವಾ ಎರಡರಿಂದಲೂ? ಯಾವ ಕೆಲಸಕ್ಕಾಗಿ ಗುರುತಿಸಬೇಕು?",
      "ನೀವು ಯಾರಿಗೆ ಸಹಾಯ ಮಾಡಲು ಬಯಸುತ್ತೀರಿ?",
      "ನಿಮ್ಮ ಸ್ವಂತ ಬದುಕಿನಲ್ಲಿ ಅತಿ ದೊಡ್ಡ ಬದಲಾವಣೆ ತಂದದ್ದು ಏನು?",
    ],
    "ml-IN": [
      "ഇനി നിങ്ങൾക്ക് വേറെ എന്തൊക്കെയാണ് പഠിക്കാനും ചെയ്യാനും ആഗ്രഹം?",
      "ആളുകൾ നിങ്ങളെ സ്വന്തം പേരിലാണോ, ഒരു ബിസിനസിന്റെ പേരിലാണോ, അതോ രണ്ടിലുമാണോ അറിയേണ്ടത്? ഏത് കാര്യത്തിനാണ് അറിയേണ്ടത്?",
      "നിങ്ങൾക്ക് ആരെയാണ് സഹായിക്കാൻ ആഗ്രഹം?",
      "നിങ്ങളുടെ സ്വന്തം ജീവിതത്തിൽ ഏറ്റവും വലിയ മാറ്റം കൊണ്ടുവന്നത് എന്താണ്?",
    ],
    "mr-IN": [
      "तुम्हाला पुढे आणखी काय शिकायचं आणि करायचं आहे?",
      "लोकांनी तुम्हाला तुमच्या स्वतःच्या नावाने ओळखावं, एखाद्या व्यवसायाच्या नावाने, की दोन्हींनी? आणि कोणत्या कामासाठी ओळखावं?",
      "तुम्हाला कुणाला मदत करायला आवडेल?",
      "तुमच्या स्वतःच्या आयुष्यात सगळ्यात मोठा बदल कशामुळे आला?",
    ],
    "od-IN": [
      "ଆପଣ ଆଗକୁ ଆଉ କ'ଣ ଶିଖିବାକୁ ଓ କରିବାକୁ ଚାହାନ୍ତି?",
      "ଆପଣ କ'ଣ ଚାହାନ୍ତି: ଲୋକେ ଆପଣଙ୍କୁ ଆପଣଙ୍କ ନିଜ ନାଁରେ ଜାଣନ୍ତୁ, କୌଣସି ବ୍ୟବସାୟର ନାଁରେ, ନା ଦୁଇଟିରେ? ଆଉ କେଉଁ କାମ ପାଇଁ ଜାଣନ୍ତୁ?",
      "ଆପଣ କାହାକୁ ସାହାଯ୍ୟ କରିବାକୁ ଚାହାନ୍ତି?",
      "ଆପଣଙ୍କ ନିଜ ଜୀବନରେ ସବୁଠୁ ବଡ଼ ପରିବର୍ତ୍ତନ କେଉଁଥିରୁ ଆସିଲା?",
    ],
    "pa-IN": [
      "ਤੁਸੀਂ ਅੱਗੇ ਹੋਰ ਕੀ ਸਿੱਖਣਾ ਅਤੇ ਕਰਨਾ ਚਾਹੁੰਦੇ ਹੋ?",
      "ਤੁਸੀਂ ਕੀ ਚਾਹੁੰਦੇ ਹੋ: ਲੋਕ ਤੁਹਾਨੂੰ ਤੁਹਾਡੇ ਆਪਣੇ ਨਾਮ ਨਾਲ ਜਾਣਨ, ਕਿਸੇ ਕਾਰੋਬਾਰ ਦੇ ਨਾਮ ਨਾਲ, ਜਾਂ ਦੋਵਾਂ ਨਾਲ? ਅਤੇ ਕਿਸ ਕੰਮ ਲਈ ਜਾਣਨ?",
      "ਤੁਸੀਂ ਕਿਸ ਦੀ ਮਦਦ ਕਰਨਾ ਚਾਹੁੰਦੇ ਹੋ?",
      "ਤੁਹਾਡੀ ਆਪਣੀ ਜ਼ਿੰਦਗੀ ਵਿੱਚ ਸਭ ਤੋਂ ਵੱਡਾ ਬਦਲਾਅ ਕਿਸ ਚੀਜ਼ ਨਾਲ ਆਇਆ?",
    ],
    "ta-IN": [
      "இனிமேல் நீங்கள் வேறு என்ன கற்றுக்கொள்ளவும் செய்யவும் விரும்புகிறீர்கள்?",
      "மக்கள் உங்களை உங்கள் சொந்தப் பெயரால் அறிய வேண்டுமா, ஒரு தொழிலின் பெயராலா, அல்லது இரண்டாலுமா? எந்த வேலைக்காக அறிய வேண்டும்?",
      "யாருக்கு உதவ விரும்புகிறீர்கள்?",
      "உங்கள் சொந்த வாழ்க்கையில் மிகப்பெரிய மாற்றத்தைக் கொண்டுவந்தது எது?",
    ],
    "te-IN": [
      "మీరు ఇంకా ఏం నేర్చుకోవాలని, ఏం చేయాలని అనుకుంటున్నారు?",
      "జనం మిమ్మల్ని మీ సొంత పేరుతో గుర్తుపట్టాలా, ఒక బిజినెస్ పేరుతోనా, లేక రెండింటితోనా? ఏ పనికి గుర్తుపట్టాలి?",
      "మీరు ఎవరికి సహాయం చేయాలనుకుంటున్నారు?",
      "మీ స్వంత జీవితంలో అతిపెద్ద మార్పు తెచ్చింది ఏంటి?",
    ],
  },
};

// People often answer in a few words and leave the best things out. One small question more helps them.
const SHORT_ANSWER = 100;
const SHORT_STORY = 600;
const FOLLOW_UPS_A_ROUND = 2;

function needsFollowUp(last: Answer, answers: Answer[]): boolean {
  const { round, answer } = last;
  if (answer === null || last.skipped || round === "weak") return false;
  if (answers.filter((a) => a.round === round && a.follows).length >= FOLLOW_UPS_A_ROUND) return false;
  // Whoever told little about their work gets a second memory help.
  if (round === "open") return answer.length < SHORT_STORY;
  if (last.follows || answer.length >= SHORT_ANSWER) return false;
  if (round === "depth") return last.depth !== null && last.depth > 0 && last.depth < (last.level ?? 1);
  // Interests and the brand question are complete with a few words.
  const index = answers.filter((a) => a.round === round && !a.follows).length - 1;
  return index !== (round === "basics" ? 3 : 1);
}

// The number of the next question.
export const nextNumber = (answers: Pick<Answer, "n">[]): number =>
  Math.max(0, ...answers.filter((a) => !isMaterial(a)).map((a) => a.n)) + 1;

export function next(
  rows: Answer[],
  topics: string[],
): Answer | NextQuestion | null {
  const all = rows.filter((a) => !isMaterial(a));
  const unanswered = all.find((a) => a.answer === null && !a.skipped);
  if (unanswered) return unanswered;

  const last = all.reduce<Answer | null>((l, a) => (l === null || a.n > l.n ? a : l), null);
  if (last && needsFollowUp(last, all)) {
    const index = all.filter((a) => a.round === last.round && !a.follows).length - 1;
    return { round: last.round, topic: last.topic, level: last.level, index, follows: last.n };
  }
  // Follow-ups do not count as questions of their own, except in depth, where they show the level again.
  const answers = all.filter((a) => !a.follows || a.round === "depth");

  const basicsCount = answers.filter((a) => a.round === "basics").length;
  if (basicsCount < 4) {
    return { round: "basics", topic: null, level: null, index: basicsCount };
  }

  const depthCount = answers.filter((a) => a.round === "depth").length;
  for (const topic of topics) {
    const topicRows = answers
      .filter((a) => a.round === "depth" && a.topic === topic)
      .sort((a, b) => a.n - b.n);
    if (topicRows.length === 0) {
      return { round: "depth", topic, level: 1, index: depthCount };
    }
    const last = topicRows[topicRows.length - 1];
    const askedLevel = last.level ?? topicRows.length;
    if (
      !last.skipped &&
      last.depth !== null &&
      last.depth >= askedLevel &&
      askedLevel < 3
    ) {
      return {
        round: "depth",
        topic,
        level: askedLevel + 1,
        index: depthCount,
      };
    }
  }

  const openCount = answers.filter((a) => a.round === "open").length;
  if (openCount < 1) {
    return { round: "open", topic: null, level: null, index: openCount };
  }

  const weakCount = answers.filter((a) => a.round === "weak").length;
  if (weakCount === 0) {
    return { round: "weak", topic: null, level: null, index: 0 };
  }

  const directionCount = answers.filter((a) => a.round === "direction").length;
  if (directionCount < 4) {
    return {
      round: "direction",
      topic: null,
      level: null,
      index: directionCount,
    };
  }

  return null;
}

// Round 1 is enough for a first profile.
export function basicsDone(
  answers: Pick<Answer, "round" | "answer" | "follows">[],
): boolean {
  return answers.filter((a) => a.round === "basics" && a.answer !== null && !a.follows).length >= 4;
}

// The question to show now. "write" means that the AI has to write it first, null that the interview is finished.
// topics is null until the AI has picked them after round 1.
export function openQuestion(
  answers: Answer[],
  topics: string[] | null,
  language: LanguageCode,
): Question | "write" | null {
  const step = next(answers, topics ?? []);
  if (step === null) return null;
  if ("question" in step) {
    const { n, round, topic, level, question, follows } = step;
    return { n, round, topic, level, question, follows: follows ?? null };
  }
  if (step.follows || step.round === "depth" || step.round === "weak") return "write";
  if (topics === null && step.round !== "basics") return "write";
  return {
    n: nextNumber(answers),
    round: step.round,
    topic: null,
    level: null,
    question: fixedQuestions[step.round][language][step.index],
    follows: null,
  };
}
