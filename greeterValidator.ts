import {containsBlockedMedicalTerms} from './safetyFilter.ts';
import type {Language, PatientGroup} from './types.ts';

export type DetectedGreetingLanguage = 'hi' | 'hinglish' | 'en';

export interface VoiceGreeterJson {
  language: DetectedGreetingLanguage;
  patient_type: PatientGroup;
  mentioned_signs: string[];
  reply_text: string;
}

export const VALID_GREETING_LANGUAGES: readonly DetectedGreetingLanguage[] = [
  'hi',
  'hinglish',
  'en',
];

export const VALID_PATIENT_TYPES: readonly PatientGroup[] = [
  'child_under_5',
  'adult',
  'elder',
  'pregnant',
];

export const VALID_GREETER_SIGN_IDS: readonly string[] = [
  'breathing_trouble',
  'fits_unconscious',
  'heavy_bleeding',
  'unable_to_drink',
  'pregnancy_danger',
  'injury_or_burn',
  'has_fever',
  'mild_cough',
  'stomach_upset',
];

export const SIGN_TO_SYMPTOM_ICON: Record<string, string> = {
  breathing_trouble: 'fast_breathing',
  fits_unconscious: 'unconscious',
  heavy_bleeding: 'bleeding',
  unable_to_drink: 'cannot_drink',
  pregnancy_danger: 'pregnancy_warning',
  injury_or_burn: 'severe_injury',
  has_fever: 'fever',
  mild_cough: 'mild_cough',
  stomach_upset: 'stomach_upset',
};

export const SAFE_MEDICAL_REFUSAL_EN =
  "I can't say what the illness is, but I can help you reach the right health worker.";

export const SAFE_MEDICAL_REFUSAL_HI =
  'मैं यह नहीं बता सकता कि बीमारी क्या है, लेकिन मैं आपको सही स्वास्थ्य कर्मी तक पहुँचने में मदद कर सकता हूँ।';

export type ValidationResult<T> =
  | {valid: true; data: T}
  | {valid: false; error: string};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Validates raw JSON (object or JSON string) returned by Gemini for the Home voice greeter.
 * Expected shape: { language, patient_type, mentioned_signs[], reply_text }.
 */
export function validateVoiceGreeterJson(
  rawInput: unknown,
): ValidationResult<VoiceGreeterJson> {
  let parsed: unknown = rawInput;

  if (typeof rawInput === 'string') {
    const cleaned = rawInput
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    if (!cleaned) {
      return {valid: false, error: 'EMPTY_JSON'};
    }
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      return {valid: false, error: 'MALFORMED_JSON'};
    }
  }

  if (!isPlainObject(parsed)) {
    return {valid: false, error: 'NOT_AN_OBJECT'};
  }

  const language = parsed.language;
  if (
    typeof language !== 'string' ||
    !VALID_GREETING_LANGUAGES.includes(language as DetectedGreetingLanguage)
  ) {
    return {valid: false, error: 'INVALID_LANGUAGE'};
  }

  const patientType = parsed.patient_type;
  if (
    typeof patientType !== 'string' ||
    !VALID_PATIENT_TYPES.includes(patientType as PatientGroup)
  ) {
    return {valid: false, error: 'INVALID_PATIENT_TYPE'};
  }

  if (!Array.isArray(parsed.mentioned_signs)) {
    return {valid: false, error: 'INVALID_MENTIONED_SIGNS'};
  }

  for (const sign of parsed.mentioned_signs) {
    if (typeof sign !== 'string') {
      return {valid: false, error: 'NON_STRING_SIGN'};
    }
  }

  const cleanSigns = Array.from(
    new Set(
      parsed.mentioned_signs.filter((s) => VALID_GREETER_SIGN_IDS.includes(s)),
    ),
  );

  if (typeof parsed.reply_text !== 'string') {
    return {valid: false, error: 'MISSING_REPLY_TEXT'};
  }

  const replyText = parsed.reply_text.replace(/\s+/g, ' ').trim();
  if (!replyText || replyText.length > 320) {
    return {valid: false, error: 'INVALID_REPLY_LENGTH'};
  }

  const safetyCheck = containsBlockedMedicalTerms(replyText);
  if (safetyCheck.blocked) {
    return {
      valid: false,
      error: `UNSAFE_MEDICAL_CONTENT:${safetyCheck.matches.join(',')}`,
    };
  }

  return {
    valid: true,
    data: {
      language: language as DetectedGreetingLanguage,
      patient_type: patientType as PatientGroup,
      mentioned_signs: cleanSigns,
      reply_text: replyText,
    },
  };
}

export function mapSignsToSymptomIcons(signs: string[]): string[] {
  const icons = new Set<string>();
  for (const sign of signs) {
    const iconId = SIGN_TO_SYMPTOM_ICON[sign];
    if (iconId) icons.add(iconId);
  }
  return Array.from(icons);
}

const HINGLISH_MARKERS =
  /\b(mere|meri|mera|ko|ka|ki|ke|hai|hain|bahut|bohot|tez|bukhar|beta|bete|beti|bachcha|bachche|baccha|bacche|maa|ma|papa|pitaji|dada|dadi|nana|nani|buzurg|saans|sans|khansi|pet|dard|ulti|khoon|khun|behosh|jhatke|chot|garbhvati|kya|kahan|kaha|kaise|kab|samjhao|batao|bataye|chahiye|nahi|nahin|aaj|kal|din|se)\b/i;

export function detectGreetingLanguageOffline(
  text: string,
  fallbackUiLang: Language = 'hi',
): DetectedGreetingLanguage {
  if (/[\u0900-\u097F]/.test(text)) {
    return 'hi';
  }
  if (HINGLISH_MARKERS.test(text)) {
    return 'hinglish';
  }
  if (/[a-zA-Z]/.test(text)) {
    return 'en';
  }
  return fallbackUiLang;
}

export function detectPatientTypeOffline(text: string): PatientGroup {
  const lower = text.toLowerCase();

  if (
    /pregnan|garbh|garbhvati|pet se|delivery|maternal|गर्भवती|गर्भ/i.test(lower)
  ) {
    return 'pregnant';
  }

  if (
    /\b(child|kid|baby|infant|toddler|son|daughter|boy|girl|beta|bete|beti|bachcha|bachche|baccha|bacche|bacha|bachi|munna|munni|shishu)\b|बच्चा|बच्चे|बच्ची|बेटा|बेटे|बेटी|शिशु/i.test(
      lower,
    )
  ) {
    return 'child_under_5';
  }

  if (
    /\b(elder|elderly|senior|old man|old woman|grandma|grandpa|grandmother|grandfather|dada|dadi|nana|nani|buzurg|baba|amma)\b|बुज़ुर्ग|बुजुर्ग|दादा|दादी|नाना|नानी/i.test(
      lower,
    )
  ) {
    return 'elder';
  }

  return 'adult';
}

const OFFLINE_GREETER_SIGN_RULES: Array<{sign: string; pattern: RegExp}> = [
  {
    sign: 'breathing_trouble',
    pattern:
      /breath|fast breathing|chest|saans|sans|dam phool|dam ghut|हाफ|हॉफ|साँस|सांस|दम/i,
  },
  {
    sign: 'fits_unconscious',
    pattern:
      /fit|seizure|convulsion|unconscious|faint|behosh|chakkar|jhatk|daura|झटके|बेहोश|दौरा|मूर्छा/i,
  },
  {
    sign: 'heavy_bleeding',
    pattern: /bleed|blood|khoon|khun|खून|रक्त/i,
  },
  {
    sign: 'unable_to_drink',
    pattern:
      /not drinking|unable to drink|cannot drink|not feeding|vomit|ulti|kha nahi|pi nahi|पी नहीं|दूध नहीं|उल्टी/i,
  },
  {
    sign: 'pregnancy_danger',
    pattern:
      /blur|swelling|baby not moving|dhundhla|sujan|bacha hil nahi|गर्भवती|सूजन|धुंधला|हलचल/i,
  },
  {
    sign: 'injury_or_burn',
    pattern:
      /burn|wound|fracture|bite|snake|injury|chot|jal|ghav|haddi|saanp|kaat|चोट|जल|घाव|हड्डी|साँप|काट/i,
  },
  {
    sign: 'has_fever',
    pattern: /fever|hot|bukhar|bukhaar|taap|बुखार|तेज़ बुखार|गरम/i,
  },
  {
    sign: 'mild_cough',
    pattern: /cough|cold|sneeze|khansi|khaansi|jukam|zukaam|खाँसी|खांसी|जुकाम/i,
  },
  {
    sign: 'stomach_upset',
    pattern: /stomach|belly|weakness|pet dard|dast|kamzori|पेट|कमज़ोरी|दस्त/i,
  },
];

export function extractSignsFromGreetingText(text: string): string[] {
  if (!text || !text.trim()) return [];
  const found = new Set<string>();
  for (const rule of OFFLINE_GREETER_SIGN_RULES) {
    if (rule.pattern.test(text)) {
      found.add(rule.sign);
    }
  }
  return Array.from(found);
}

const EMERGENCY_SIGNS = new Set([
  'breathing_trouble',
  'fits_unconscious',
  'heavy_bleeding',
  'unable_to_drink',
  'pregnancy_danger',
]);

export function buildOfflineVoiceGreeterFallback(
  text: string,
  uiLang: Language = 'hi',
): VoiceGreeterJson {
  const language = detectGreetingLanguageOffline(text, uiLang);
  const patient_type = detectPatientTypeOffline(text);
  const mentioned_signs = extractSignsFromGreetingText(text);
  const hasEmergency = mentioned_signs.some((s) => EMERGENCY_SIGNS.has(s));

  let reply_text: string;

  if (language === 'hi') {
    reply_text = hasEmergency
      ? 'चिंता न करें, यह गंभीर संकेत हो सकता है — अभी जाँच के सवाल पूरा करें और ज़रूरत हो तो तुरंत 108 कॉल करें।'
      : 'मैं समझ गया, चलिए अभी कुछ सरल सवालों से देखते हैं कि किस स्वास्थ्य दरवाज़े पर जाना सही रहेगा।';
  } else if (language === 'hinglish') {
    reply_text = hasEmergency
      ? 'Chinta na karein, yeh gambhir sanket ho sakta hai — abhi aasaan sawaalon se check karein ya turant 108 call karein.'
      : 'Main samajh gaya, chaliye abhi kuch aasaan sawaalon se dekhte hain ki kis health centre par jaana sahi rahega.';
  } else {
    reply_text = hasEmergency
      ? 'Stay calm, that sounds urgent — let us complete these quick safety checks right away or call 108 if needed.'
      : 'I understand, let us answer a few quick questions together so I can guide you to the right health door.';
  }

  return {
    language,
    patient_type,
    mentioned_signs,
    reply_text,
  };
}

const NAVIGATION_TOPIC_PATTERN =
  /\b(app|tab|tabs|button|screen|colour|colours|color|colors|red|amber|yellow|green|laal|peela|pila|hara|nearest|centre|center|clinic|phc|chc|sub-centre|subcentre|hospital|asha|anm|108|ambulance|find care|find_care|check|result|worker|pin|1234|dashboard|learn|idea|pdf|print|csv|offline|pwa|language|hindi|english|kendra|aspatal|kahan|kaha|kaise|how to|where|meaning|matlab|samjhao)\b|कहाँ|कहां|कैसे|रंग|लाल|पीला|हरा|केंद्र|अस्पताल|आशा|एम्बुलेंस|परिणाम|जाँच|पिन/i;

const MEDICAL_ADVICE_PATTERN =
  /\b(medicine|medicines|tablet|tablets|pill|pills|syrup|capsule|dose|dosage|dawai|dava|davai|goli|kadha|kaadha|nuskha|remedy|remedies|cure|treat|treatment|diagnose|diagnosis|what disease|which disease|what illness|which illness|is it|could it be|malaria|dengue|typhoid|pneumonia|infection|covid|diabetes|asthma|jaundice|viral|paracetamol|crocin|dolo|ibuprofen|antibiotic|ors|what should i take|what to eat|bimari|rog|ilaaj|ilaj|upay)\b|दवा|दवाई|गोली|खुराक|काढ़ा|नुस्खा|इलाज|बीमारी|रोग|निदान|मलेरिया|डेंगू|टाइफाइड|निमोनिया|संक्रमण|क्या खाऊँ|क्या लूँ|कौन सी बीमारी/i;

export function isMedicalAdviceQuestion(question: string): boolean {
  const q = question.trim();
  if (!q) return false;
  if (MEDICAL_ADVICE_PATTERN.test(q)) {
    return true;
  }
  // If user asks "why do I have..." / "what is wrong with..." without mentioning app navigation
  if (
    !NAVIGATION_TOPIC_PATTERN.test(q) &&
    /\b(fever|bukhar|cough|khansi|pain|dard|bleeding|khoon|headache|vomit|ulti|symptom|symptoms|lakshan)\b|बुखार|खाँसी|दर्द|खून|उल्टी|लक्षण/i.test(
      q,
    )
  ) {
    return true;
  }
  return false;
}

export function buildOfflineNavigationHelp(
  question: string,
  uiLang: Language,
): {text: string; isMedicalRefusal: boolean} {
  const q = question.trim();
  const qLang = detectGreetingLanguageOffline(q, uiLang);

  if (isMedicalAdviceQuestion(q)) {
    return {
      text:
        qLang === 'hi'
          ? `${SAFE_MEDICAL_REFUSAL_EN} (${SAFE_MEDICAL_REFUSAL_HI})`
          : SAFE_MEDICAL_REFUSAL_EN,
      isMedicalRefusal: true,
    };
  }

  const lower = q.toLowerCase();

  // Colours / levels question
  if (
    /colou?r|red|amber|yellow|green|rang|laal|peela|pila|hara|रंग|लाल|पीला|हरा|मतलब/i.test(
      lower,
    )
  ) {
    if (qLang === 'hi') {
      return {
        text: 'लाल (RED) का मतलब है तुरंत 108 कॉल करके PHC/अस्पताल जाएँ, पीला (AMBER) का मतलब आज ही उप-केंद्र या PHC जाएँ, और हरा (GREEN) का मतलब इस सप्ताह आशा दीदी या ANM से मिलें।',
        isMedicalRefusal: false,
      };
    }
    if (qLang === 'hinglish') {
      return {
        text: 'Laal (RED) ka matlab hai turant 108 call karke hospital jaayein, Peela (AMBER) ka matlab aaj hi Sub-Centre ya PHC jaayein, aur Hara (GREEN) ka matlab is hafte ASHA didi ya ANM se milein.',
        isMedicalRefusal: false,
      };
    }
    return {
      text: 'RED means call 108 and go now, AMBER means visit the Sub-Centre or PHC today, and GREEN means meet ASHA or ANM this week.',
      isMedicalRefusal: false,
    };
  }

  // Nearest centre / transport / Find Care question
  if (
    /nearest|centre|center|clinic|phc|chc|sub-?centre|hospital|find care|asha|108|kendra|aspatal|nazdeek|kahan|kaha|केंद्र|अस्पताल|नज़दीक|कहाँ|कहां|पता/i.test(
      lower,
    )
  ) {
    if (qLang === 'hi') {
      return {
        text: 'नज़दीकी आशा घर, उप-केंद्र, PHC, CHC और जिला अस्पताल की दूरी, समय और कॉल बटन देखने के लिए नीचे "केंद्र" (Find Care) टैब खोलें; आपात स्थिति में ऊपर लाल 108 बटन दबाएँ।',
        isMedicalRefusal: false,
      };
    }
    if (qLang === 'hinglish') {
      return {
        text: 'Sabse nazdeeki ASHA ghar, Sub-Centre, PHC ya hospital ki doori aur call button dekhne ke liye "Find Care / केंद्र" tab kholein; emergency mein upar 108 button dabayein.',
        isMedicalRefusal: false,
      };
    }
    return {
      text: 'Open the Find Care tab to see distances, hours, transport tips, and one-tap call buttons for ASHA home, Sub-Centre, PHC, CHC, and Hospital.',
      isMedicalRefusal: false,
    };
  }

  // Health worker / PIN / Dashboard / Check flow
  if (/worker|pin|1234|dashboard|report|आशा मोड|पिन|डैशबोर्ड/i.test(lower)) {
    if (qLang === 'hi') {
      return {
        text: 'आशा कार्यकर्ता मोड के लिए "और → आशा मोड" खोलें और डेमो पिन 1234 दर्ज करें; वहाँ आप अलर्ट देख और फ्लैग किए गए केस जांच सकती हैं।',
        isMedicalRefusal: false,
      };
    }
    return {
      text: 'Open More -> Worker Mode and enter demo PIN 1234 to review alerts, filter flagged cases, and update status notes.',
      isMedicalRefusal: false,
    };
  }

  // General navigation guidance
  if (qLang === 'hi') {
    return {
      text: 'लक्षणों की जाँच के लिए "जाँच शुरू करें" दबाएँ, नज़दीकी केंद्र देखने के लिए "केंद्र" टैब खोलें, और खतरे के संकेत सीखने के लिए "सीखें" टैब देखें।',
      isMedicalRefusal: false,
    };
  }
  if (qLang === 'hinglish') {
    return {
      text: 'Check shuru karne ke liye bada mic button dabayein, nazdeeki centre ke liye "Find Care / केंद्र" tab kholein, aur sanket samajhne ke liye "Learn / सीखें" dekhein.',
      isMedicalRefusal: false,
    };
  }
  return {
    text: 'Tap the Start Check mic button to answer quick safety questions, open Find Care for nearby centres and 108 transport help, or open Learn to hear warning-sign guides.',
    isMedicalRefusal: false,
  };
}
