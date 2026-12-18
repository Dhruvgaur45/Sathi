import {sanitizeGuidanceText} from './safetyFilter.ts';
import type {
  AnswerValue,
  DurationValue,
  Language,
  PatientGroup,
} from './types.ts';

export type TriStateSign = 'yes' | 'no' | 'unsure';

export const FIXED_CHECK_SIGN_KEYS = [
  'breathing_trouble',
  'heavy_bleeding',
  'fits',
  'cannot_drink',
  'fever_days',
  'pregnancy_danger',
  'injury_burn',
] as const;

export type FixedCheckSignKey = (typeof FIXED_CHECK_SIGN_KEYS)[number];

export type BooleanCheckSignKey = Exclude<FixedCheckSignKey, 'fever_days'>;

export const BOOLEAN_CHECK_SIGN_KEYS: readonly BooleanCheckSignKey[] = [
  'breathing_trouble',
  'heavy_bleeding',
  'fits',
  'cannot_drink',
  'pregnancy_danger',
  'injury_burn',
];

export interface CheckSignsPayload {
  breathing_trouble?: TriStateSign;
  heavy_bleeding?: TriStateSign;
  fits?: TriStateSign;
  cannot_drink?: TriStateSign;
  fever_days?: number | null;
  pregnancy_danger?: TriStateSign;
  injury_burn?: TriStateSign;
}

export interface CheckExtractionJson {
  signs: CheckSignsPayload;
}

export const SIGN_KEY_TO_QUESTION_ID: Record<BooleanCheckSignKey, string> = {
  breathing_trouble: 'breathing_trouble',
  heavy_bleeding: 'heavy_bleeding',
  fits: 'fits_unconscious',
  cannot_drink: 'unable_to_drink',
  pregnancy_danger: 'pregnancy_danger',
  injury_burn: 'injury_or_burn',
};

export const SIGN_KEY_TO_ICON_ID: Record<BooleanCheckSignKey, string> = {
  breathing_trouble: 'fast_breathing',
  heavy_bleeding: 'bleeding',
  fits: 'unconscious',
  cannot_drink: 'cannot_drink',
  pregnancy_danger: 'pregnancy_warning',
  injury_burn: 'severe_injury',
};

export type ValidationResult<T> =
  | {valid: true; data: T}
  | {valid: false; error: string};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Validates Gemini JSON strictly against:
 * { signs: { breathing_trouble?: "yes|no|unsure", heavy_bleeding?: ..., fits?: ..., cannot_drink?: ..., fever_days?: number|null, pregnancy_danger?: ..., injury_burn?: ... } }
 * Rejects any unexpected sign keys outside our fixed danger-sign list.
 */
export function validateCheckExtractionJson(
  rawInput: unknown,
): ValidationResult<CheckExtractionJson> {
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

  if (!isPlainObject(parsed) || !isPlainObject(parsed.signs)) {
    return {valid: false, error: 'MISSING_SIGNS_OBJECT'};
  }

  const rawSigns = parsed.signs;
  const keys = Object.keys(rawSigns);

  for (const key of keys) {
    if (!FIXED_CHECK_SIGN_KEYS.includes(key as FixedCheckSignKey)) {
      return {valid: false, error: `UNEXPECTED_SIGN_KEY:${key}`};
    }
  }

  const cleanSigns: CheckSignsPayload = {};

  for (const key of BOOLEAN_CHECK_SIGN_KEYS) {
    if (!(key in rawSigns)) continue;
    const val = rawSigns[key];
    if (val === null || val === undefined) continue;
    if (val !== 'yes' && val !== 'no' && val !== 'unsure') {
      return {valid: false, error: `INVALID_TRISTATE_VALUE:${key}`};
    }
    cleanSigns[key] = val;
  }

  if ('fever_days' in rawSigns) {
    const fd = rawSigns.fever_days;
    if (fd === null || fd === undefined) {
      cleanSigns.fever_days = null;
    } else if (typeof fd === 'number' && Number.isFinite(fd) && fd >= 0 && fd <= 365) {
      cleanSigns.fever_days = Math.round(fd);
    } else {
      return {valid: false, error: 'INVALID_FEVER_DAYS'};
    }
  }

  return {
    valid: true,
    data: {signs: cleanSigns},
  };
}

/**
 * Strips any unknown sign keys before validation if an upstream LLM accidentally added extra keys,
 * or keeps strict validation helper separate for tests.
 */
export function filterToFixedSignKeys(rawInput: unknown): CheckExtractionJson | null {
  if (!isPlainObject(rawInput) || !isPlainObject(rawInput.signs)) {
    return null;
  }
  const filteredSigns: Record<string, unknown> = {};
  for (const key of FIXED_CHECK_SIGN_KEYS) {
    if (key in rawInput.signs) {
      filteredSigns[key] = rawInput.signs[key];
    }
  }
  const res = validateCheckExtractionJson({signs: filteredSigns});
  return res.valid ? res.data : null;
}

const VAGUE_PATTERNS =
  /\b(thoda thoda|thoda|halka sa|shayad|pata nahi|pata nhi|maloom nahi|malum nahi|confirm nahi|clear nahi|not sure|unsure|maybe|somewhat|a little|slightly|don'?t know|idk|unclear|might be)\b|थोड़ा[\s-]*थोड़ा|थोड़ा|पता नहीं|मालूम नहीं|शायद|साफ़ नहीं|पक्का नहीं/i;

const NEGATION_PATTERNS =
  /\b(no|not|none|never|nothing|without|nahi|nahin|nhi|na|theek|thik|normal|fine|stopped|band)\b|नहीं|ठीक|सामान्य/i;

const SIGN_REGEX_MAP: Array<{key: BooleanCheckSignKey; rx: RegExp}> = [
  {
    key: 'breathing_trouble',
    rx: /breath|fast breathing|chest|saans|sans|dam phool|dam ghut|साँस|सांस|दम/i,
  },
  {
    key: 'heavy_bleeding',
    rx: /bleed|blood|khoon|khun|खून|रक्त/i,
  },
  {
    key: 'fits',
    rx: /fit|seizure|convulsion|unconscious|faint|behosh|jhatk|daura|झटके|बेहोश|दौरा|मूर्छा/i,
  },
  {
    key: 'cannot_drink',
    rx: /drink|feed|fluid|water|milk|vomit|ulti|peena|pi |kha |दूध|पानी|पी नहीं|पी पा|उल्टी/i,
  },
  {
    key: 'pregnancy_danger',
    rx: /pregnan|blur|swelling|baby not moving|garbh|sujan|dhundhla|halchal|गर्भवती|सूजन|धुंधला|हलचल/i,
  },
  {
    key: 'injury_burn',
    rx: /burn|wound|fracture|bite|snake|injury|chot|jal|ghav|haddi|saanp|kaat|चोट|जल|घाव|हड्डी|साँप|काट/i,
  },
];

function classifyClausePolarity(clause: string): TriStateSign {
  if (VAGUE_PATTERNS.test(clause)) {
    return 'unsure';
  }
  if (NEGATION_PATTERNS.test(clause)) {
    return 'no';
  }
  return 'yes';
}

export function extractCheckSignsOffline(text: string): CheckExtractionJson {
  const signs: CheckSignsPayload = {};
  if (!text || !text.trim()) {
    return {signs};
  }

  const clauses = text
    .split(/[,.;।!?]+|\b(?:aur|and|but|par|lekin|और|पर|लेकिन)\b/i)
    .map((c) => c.trim())
    .filter(Boolean);

  for (const clause of clauses) {
    for (const item of SIGN_REGEX_MAP) {
      if (item.rx.test(clause)) {
        const polarity = classifyClausePolarity(clause);
        // Priority: yes > unsure > no if mentioned across clauses
        const existing = signs[item.key];
        if (
          !existing ||
          polarity === 'yes' ||
          (polarity === 'unsure' && existing === 'no')
        ) {
          signs[item.key] = polarity;
        }
      }
    }

    // Extract fever days if mentioned
    const feverMatch = /fever|bukhar|bukhaar|hot|बुखार|गरम/i.test(clause);
    if (feverMatch) {
      if (VAGUE_PATTERNS.test(clause) && !/\d+/.test(clause)) {
        // Fever mentioned vaguely without exact days -> keep fever_days null
        if (signs.fever_days === undefined) {
          signs.fever_days = null;
        }
      } else if (NEGATION_PATTERNS.test(clause) && !/\d+/.test(clause)) {
        signs.fever_days = 0;
      } else {
        const dayMatch = clause.match(
          /(\d+)\s*(?:days?|din|dino|dinon|दिन|दिनों)/i,
        );
        if (dayMatch) {
          signs.fever_days = Math.min(365, Math.max(0, Number(dayMatch[1])));
        } else if (/\b(today|aaj|1 day|ek din|आज|एक दिन)\b/i.test(clause)) {
          signs.fever_days = 1;
        } else if (/\b(two days|do din|2 din|दो दिन)\b/i.test(clause)) {
          signs.fever_days = 2;
        } else if (/\b(three days|teen din|3 din|तीन दिन|several days|kai din|कई दिन)\b/i.test(clause)) {
          signs.fever_days = 3;
        } else if (signs.fever_days === undefined) {
          signs.fever_days = null;
        }
      }
    }
  }

  return {signs};
}

/**
 * Converts confirmed signs + optional feverPresence into rule-engine answers and extractedDangerSigns.
 */
export function buildRuleEngineInputsFromSigns(params: {
  signs: CheckSignsPayload;
  feverPresence?: TriStateSign;
}): {
  prefilledAnswers: Record<string, AnswerValue | DurationValue>;
  positiveSigns: string[];
  answeredQuestionIds: Set<string>;
} {
  const {signs, feverPresence} = params;
  const prefilledAnswers: Record<string, AnswerValue | DurationValue> = {};
  const positiveSigns: string[] = [];
  const answeredQuestionIds = new Set<string>();

  for (const key of BOOLEAN_CHECK_SIGN_KEYS) {
    const val = signs[key];
    if (!val) continue;
    const qId = SIGN_KEY_TO_QUESTION_ID[key];
    answeredQuestionIds.add(qId);

    if (val === 'yes') {
      prefilledAnswers[qId] = 'yes';
      if (key === 'breathing_trouble') positiveSigns.push('breathing_trouble');
      if (key === 'heavy_bleeding') positiveSigns.push('heavy_bleeding');
      if (key === 'fits') positiveSigns.push('fits_unconscious');
      if (key === 'cannot_drink') positiveSigns.push('unable_to_drink');
      if (key === 'pregnancy_danger') positiveSigns.push('pregnancy_danger');
      if (key === 'injury_burn') positiveSigns.push('injury_or_burn');
    } else if (val === 'no') {
      prefilledAnswers[qId] = 'no';
    } else {
      prefilledAnswers[qId] = 'unknown';
    }
  }

  if (typeof signs.fever_days === 'number') {
    if (signs.fever_days === 0) {
      prefilledAnswers['has_fever'] = 'no';
      answeredQuestionIds.add('has_fever');
    } else {
      prefilledAnswers['has_fever'] = 'yes';
      answeredQuestionIds.add('has_fever');
      positiveSigns.push('has_fever');

      prefilledAnswers['duration_days'] =
        signs.fever_days >= 3
          ? '3_plus'
          : signs.fever_days === 2
            ? '2_days'
            : '1_day';
      answeredQuestionIds.add('duration_days');
    }
  } else if (feverPresence) {
    answeredQuestionIds.add('has_fever');
    if (feverPresence === 'yes') {
      prefilledAnswers['has_fever'] = 'yes';
      positiveSigns.push('has_fever');
    } else if (feverPresence === 'no') {
      prefilledAnswers['has_fever'] = 'no';
    } else {
      prefilledAnswers['has_fever'] = 'unknown';
      prefilledAnswers['duration_days'] = 'unknown';
      answeredQuestionIds.add('duration_days');
    }
  }

  return {prefilledAnswers, positiveSigns, answeredQuestionIds};
}

export function interpretFreeformAnswerOffline(text: string): TriStateSign {
  const clean = text.trim().toLowerCase();
  if (!clean) return 'unsure';

  if (VAGUE_PATTERNS.test(clean)) {
    return 'unsure';
  }
  if (
    /^(no|nahi|nahin|nhi|na|nope|नहीं|ना)\b/i.test(clean) ||
    NEGATION_PATTERNS.test(clean)
  ) {
    return 'no';
  }
  if (/^(yes|haan|ha|han|ji|bilkul|हाँ|हां|जी)\b/i.test(clean)) {
    return 'yes';
  }
  return 'unsure';
}

export function getPatientAwareFallbackQuestion(params: {
  questionId: string;
  patientGroup: PatientGroup;
  language: Language;
  defaultHi: string;
  defaultEn: string;
}): string {
  const {questionId, patientGroup, language, defaultHi, defaultEn} = params;

  if (patientGroup === 'child_under_5') {
    const childMap: Record<string, {hi: string; en: string}> = {
      breathing_trouble: {
        hi: 'क्या बच्चे की साँस तेज़ चल रही है, या साँस लेते समय पसलियाँ अंदर धँस रही हैं?',
        en: 'Is the child breathing fast, or is the chest pulling inward with each breath?',
      },
      fits_unconscious: {
        hi: 'क्या बच्चे को झटके आए हैं, बेहोशी है, या बहुत सुस्त होकर जाग नहीं रहा है?',
        en: 'Has the child had fits, fainting, or trouble waking up?',
      },
      heavy_bleeding: {
        hi: 'क्या बच्चे को कहीं से ज़्यादा खून बह रहा है जो रुक नहीं रहा?',
        en: 'Does the child have heavy bleeding that will not stop?',
      },
      unable_to_drink: {
        hi: 'क्या बच्चा दूध या पानी पी पा रहा है, या जो भी पीता है तुरंत उल्टी कर देता है?',
        en: 'Is the baby unable to feed or drink, or throwing up everything?',
      },
      injury_or_burn: {
        hi: 'क्या बच्चे को कोई गहरी चोट, बड़ा जलना, या किसी जानवर/साँप के काटने की बात है?',
        en: 'Does the child have a deep wound, big burn, or an animal/snake bite?',
      },
      has_fever: {
        hi: 'क्या बच्चे का शरीर बहुत गरम लग रहा है या बुखार है?',
        en: 'Does the child feel hot or have a fever?',
      },
      duration_days: {
        hi: 'बच्चे को यह परेशानी कितने दिनों से है?',
        en: 'How many days has the child had this problem?',
      },
    };
    const match = childMap[questionId];
    if (match) return language === 'hi' ? match.hi : match.en;
  }

  if (patientGroup === 'elder') {
    const elderMap: Record<string, {hi: string; en: string}> = {
      unable_to_drink: {
        hi: 'क्या बुज़ुर्ग पानी या खाना निगल पा रहे हैं, या लगातार उल्टी हो रही है?',
        en: 'Are they able to drink water or keep fluids down without vomiting?',
      },
      breathing_trouble: {
        hi: 'क्या बुज़ुर्ग को साँस लेने में तकलीफ़ हो रही है या बैठने पर भी साँस फूल रही है?',
        en: 'Are they having trouble breathing or shortness of breath even at rest?',
      },
    };
    const match = elderMap[questionId];
    if (match) return language === 'hi' ? match.hi : match.en;
  }

  if (patientGroup === 'pregnant') {
    const pregMap: Record<string, {hi: string; en: string}> = {
      heavy_bleeding: {
        hi: 'क्या गर्भवती महिला को कोई भी खून बहने की समस्या हो रही है?',
        en: 'Is the pregnant woman having any bleeding?',
      },
      unable_to_drink: {
        hi: 'क्या वह पानी या खाना रख पा रही हैं, या बार-बार उल्टी हो रही है?',
        en: 'Is she unable to keep fluids down or vomiting repeatedly?',
      },
    };
    const match = pregMap[questionId];
    if (match) return language === 'hi' ? match.hi : match.en;
  }

  return language === 'hi' ? defaultHi : defaultEn;
}

export function validateRewrittenQuestionText(
  candidate: string,
  safeFallback: string,
): string {
  const checked = sanitizeGuidanceText(candidate, safeFallback);
  return checked.text;
}
