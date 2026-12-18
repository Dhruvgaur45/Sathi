import {
  extractCheckSignsOffline,
  getPatientAwareFallbackQuestion,
  interpretFreeformAnswerOffline,
  validateCheckExtractionJson,
  validateRewrittenQuestionText,
  type CheckSignsPayload,
  type TriStateSign,
} from '../lib/checkAiValidator';
import {
  SAFE_MEDICAL_REFUSAL_EN,
  buildOfflineNavigationHelp,
  buildOfflineVoiceGreeterFallback,
  validateVoiceGreeterJson,
  type VoiceGreeterJson,
} from '../lib/greeterValidator';
import {stripPersonalData} from '../lib/piiSanitizer';
import {sanitizeGuidanceText} from '../lib/safetyFilter';
import {extractDangerSignsOffline} from '../lib/triageEngine';
import type {Language, PatientGroup, TriageResult} from '../lib/types';

export const GEMINI_MODEL = 'gemini-4-hydrogen';

export const SAATHI_SYSTEM_INSTRUCTION =
  "You are Saathi, a care-navigation guide for rural Indian families. You never diagnose, name diseases, or mention medicines, dosages or home remedies. You only help people find the right health worker and explain results in simple, kind Hindi or English. If asked for medical advice, say: 'I can't say what the illness is, but I can help you reach the right health worker.' If any emergency sign appears, say: Go now, call 108.";

const CLIENT_TIMEOUT_MS = 8000;
const CLIENT_MAX_RETRIES = 1;

async function fetchJsonWithTimeoutAndRetry<T>(
  url: string,
  payload: unknown,
): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('OFFLINE');
  }

  let lastError: unknown;

  for (let attempt = 0; attempt <= CLIENT_MAX_RETRIES; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);

    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (!resp.ok) {
        const errBody = (await resp.json().catch(() => ({}))) as {error?: string};
        const httpErr = new Error(errBody.error || `HTTP_${resp.status}`);
        (httpErr as Error & {noRetry?: boolean}).noRetry =
          resp.status === 429 || resp.status === 503;
        throw httpErr;
      }

      return (await resp.json()) as T;
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
      if (
        attempt < CLIENT_MAX_RETRIES &&
        !(err as {noRetry?: boolean})?.noRetry
      ) {
        await new Promise((r) => setTimeout(r, 350));
      } else {
        break;
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error('GEMINI_UNAVAILABLE');
}

export interface ExtractSignsResponse {
  detectedSigns: string[];
  note: string;
  isAiGenerated: boolean;
  usedFallback: boolean;
}

export async function extractDangerSignsWithSaathi(params: {
  text: string;
  patientGroup: PatientGroup | null;
  language: Language;
}): Promise<ExtractSignsResponse> {
  const scrubbedText = stripPersonalData(params.text);
  const offlineSigns = extractDangerSignsOffline(scrubbedText);

  if (!scrubbedText) {
    return {
      detectedSigns: [],
      note: '',
      isAiGenerated: false,
      usedFallback: false,
    };
  }

  try {
    const data = await fetchJsonWithTimeoutAndRetry<{
      detectedSigns?: string[];
      note?: string;
    }>('/api/triage/extract', {
      text: scrubbedText,
      patientGroup: params.patientGroup ?? 'adult',
      language: params.language,
    });

    const safeNote = data.note
      ? sanitizeGuidanceText(
          data.note,
          params.language === 'hi'
            ? 'मैं यह नहीं बता सकता कि बीमारी क्या है, लेकिन मैं आपको सही स्वास्थ्य कर्मी तक पहुँचने में मदद कर सकता हूँ।'
            : "I can't say what the illness is, but I can help you reach the right health worker.",
        ).text
      : '';

    return {
      detectedSigns: Array.from(
        new Set([...(data.detectedSigns ?? []), ...offlineSigns]),
      ),
      note: safeNote,
      isAiGenerated: true,
      usedFallback: false,
    };
  } catch {
    return {
      detectedSigns: offlineSigns,
      note: '',
      isAiGenerated: false,
      usedFallback: true,
    };
  }
}

export interface SafeAiTextResult {
  text: string;
  isAiGenerated: boolean;
  usedFallback: boolean;
  wasFiltered: boolean;
}

export async function explainTriageResultWithSaathi(params: {
  result: TriageResult;
  patientGroup: PatientGroup;
  language: Language;
}): Promise<SafeAiTextResult> {
  const {result, patientGroup, language} = params;
  const fallbackText =
    language === 'hi'
      ? `${result.reasonHi} ${result.actionHi}`
      : `${result.reasonEn} ${result.actionEn}`;

  try {
    const data = await fetchJsonWithTimeoutAndRetry<{
      explanation?: string;
      wasFiltered?: boolean;
      isAiGenerated?: boolean;
    }>('/api/triage/explain', {
      level: result.level,
      reasonHi: result.reasonHi,
      reasonEn: result.reasonEn,
      workerHi: result.workerHi,
      workerEn: result.workerEn,
      actionHi: result.actionHi,
      actionEn: result.actionEn,
      patientGroup,
      language,
      escalatedDueToUncertainty: result.escalatedDueToUncertainty,
    });

    const checked = sanitizeGuidanceText(data.explanation ?? '', fallbackText);
    return {
      text: checked.text,
      isAiGenerated: Boolean(data.isAiGenerated) && !checked.wasFiltered,
      usedFallback: checked.wasFiltered || !data.isAiGenerated,
      wasFiltered: Boolean(data.wasFiltered) || checked.wasFiltered,
    };
  } catch {
    return {
      text: fallbackText,
      isAiGenerated: false,
      usedFallback: true,
      wasFiltered: false,
    };
  }
}

export async function getCareNavigationGuidance(params: {
  topic: string;
  context: string;
  language: Language;
  fallbackText: string;
}): Promise<SafeAiTextResult> {
  const cleanTopic = stripPersonalData(params.topic);
  const cleanContext = stripPersonalData(params.context);
  const cleanFallback = stripPersonalData(params.fallbackText);

  try {
    const data = await fetchJsonWithTimeoutAndRetry<{
      text?: string;
      wasFiltered?: boolean;
      isAiGenerated?: boolean;
    }>('/api/ai/guide', {
      topic: cleanTopic,
      context: cleanContext,
      language: params.language,
      fallbackText: cleanFallback,
    });

    const checked = sanitizeGuidanceText(data.text ?? '', cleanFallback);
    return {
      text: checked.text,
      isAiGenerated: Boolean(data.isAiGenerated) && !checked.wasFiltered,
      usedFallback: checked.wasFiltered || !data.isAiGenerated,
      wasFiltered: Boolean(data.wasFiltered) || checked.wasFiltered,
    };
  } catch {
    return {
      text: cleanFallback,
      isAiGenerated: false,
      usedFallback: true,
      wasFiltered: false,
    };
  }
}

export interface VoiceGreeterResult extends VoiceGreeterJson {
  isAiGenerated: boolean;
  usedFallback: boolean;
  validationFailed: boolean;
}

export async function greetFamilyWithSaathi(params: {
  text: string;
  uiLanguage: Language;
}): Promise<VoiceGreeterResult> {
  const scrubbedText = stripPersonalData(params.text);
  const fallback = buildOfflineVoiceGreeterFallback(
    scrubbedText,
    params.uiLanguage,
  );

  if (!scrubbedText) {
    return {
      ...fallback,
      isAiGenerated: false,
      usedFallback: true,
      validationFailed: false,
    };
  }

  try {
    const raw = await fetchJsonWithTimeoutAndRetry<unknown>('/api/ai/greet', {
      text: scrubbedText,
      uiLanguage: params.uiLanguage,
    });

    const validation = validateVoiceGreeterJson(raw);
    if (!validation.valid) {
      return {
        ...fallback,
        isAiGenerated: false,
        usedFallback: true,
        validationFailed: true,
      };
    }

    return {
      ...validation.data,
      isAiGenerated: true,
      usedFallback: false,
      validationFailed: false,
    };
  } catch {
    return {
      ...fallback,
      isAiGenerated: false,
      usedFallback: true,
      validationFailed: false,
    };
  }
}

export interface NavigationHelpResult extends SafeAiTextResult {
  isMedicalRefusal: boolean;
}

export async function askNavigationHelpWithSaathi(params: {
  question: string;
  language: Language;
}): Promise<NavigationHelpResult> {
  const scrubbedQuestion = stripPersonalData(params.question);
  const offline = buildOfflineNavigationHelp(scrubbedQuestion, params.language);

  if (!scrubbedQuestion) {
    return {
      text: offline.text,
      isMedicalRefusal: offline.isMedicalRefusal,
      isAiGenerated: false,
      usedFallback: true,
      wasFiltered: false,
    };
  }

  if (offline.isMedicalRefusal) {
    return {
      text: offline.text,
      isMedicalRefusal: true,
      isAiGenerated: false,
      usedFallback: true,
      wasFiltered: false,
    };
  }

  try {
    const data = await fetchJsonWithTimeoutAndRetry<{
      text?: string;
      isMedicalRefusal?: boolean;
      wasFiltered?: boolean;
      isAiGenerated?: boolean;
    }>('/api/ai/help', {
      question: scrubbedQuestion,
      language: params.language,
    });

    if (data.isMedicalRefusal) {
      return {
        text: SAFE_MEDICAL_REFUSAL_EN,
        isMedicalRefusal: true,
        isAiGenerated: Boolean(data.isAiGenerated),
        usedFallback: false,
        wasFiltered: false,
      };
    }

    const checked = sanitizeGuidanceText(data.text ?? '', SAFE_MEDICAL_REFUSAL_EN);
    return {
      text: checked.text,
      isMedicalRefusal: checked.wasFiltered,
      isAiGenerated: Boolean(data.isAiGenerated) && !checked.wasFiltered,
      usedFallback: checked.wasFiltered || !data.isAiGenerated,
      wasFiltered: Boolean(data.wasFiltered) || checked.wasFiltered,
    };
  } catch {
    return {
      text: offline.text,
      isMedicalRefusal: offline.isMedicalRefusal,
      isAiGenerated: false,
      usedFallback: true,
      wasFiltered: false,
    };
  }
}

export interface CheckSignsExtractionResult {
  signs: CheckSignsPayload;
  isAiGenerated: boolean;
  usedFallback: boolean;
  validationFailed: boolean;
}

export async function extractCheckSignsWithSaathi(params: {
  text: string;
  patientGroup: PatientGroup;
  language: Language;
}): Promise<CheckSignsExtractionResult> {
  const scrubbedText = stripPersonalData(params.text);
  const offline = extractCheckSignsOffline(scrubbedText);

  if (!scrubbedText) {
    return {
      signs: {},
      isAiGenerated: false,
      usedFallback: false,
      validationFailed: false,
    };
  }

  try {
    const raw = await fetchJsonWithTimeoutAndRetry<unknown>(
      '/api/triage/extract-signs',
      {
        text: scrubbedText,
        patientGroup: params.patientGroup,
        language: params.language,
      },
    );

    const validation = validateCheckExtractionJson(raw);
    if (!validation.valid) {
      return {
        signs: offline.signs,
        isAiGenerated: false,
        usedFallback: true,
        validationFailed: true,
      };
    }

    return {
      signs: validation.data.signs,
      isAiGenerated: true,
      usedFallback: false,
      validationFailed: false,
    };
  } catch {
    return {
      signs: offline.signs,
      isAiGenerated: false,
      usedFallback: true,
      validationFailed: false,
    };
  }
}

export interface RewrittenQuestionsResult {
  rewritten: Record<string, string>;
  isAiGenerated: boolean;
  usedFallback: boolean;
}

export async function rewriteCheckQuestionsWithSaathi(params: {
  questions: Array<{id: string; defaultHi: string; defaultEn: string}>;
  patientGroup: PatientGroup;
  language: Language;
}): Promise<RewrittenQuestionsResult> {
  const fallbackMap: Record<string, string> = {};
  for (const q of params.questions) {
    fallbackMap[q.id] = getPatientAwareFallbackQuestion({
      questionId: q.id,
      patientGroup: params.patientGroup,
      language: params.language,
      defaultHi: q.defaultHi,
      defaultEn: q.defaultEn,
    });
  }

  if (params.questions.length === 0) {
    return {rewritten: fallbackMap, isAiGenerated: false, usedFallback: false};
  }

  try {
    const data = await fetchJsonWithTimeoutAndRetry<{
      rewritten?: Record<string, string>;
    }>('/api/triage/rewrite-questions', {
      questions: params.questions,
      patientGroup: params.patientGroup,
      language: params.language,
    });

    const sanitized: Record<string, string> = {};
    for (const q of params.questions) {
      const candidate = data.rewritten?.[q.id] ?? '';
      sanitized[q.id] = candidate
        ? validateRewrittenQuestionText(candidate, fallbackMap[q.id])
        : fallbackMap[q.id];
    }

    return {
      rewritten: sanitized,
      isAiGenerated: true,
      usedFallback: false,
    };
  } catch {
    return {
      rewritten: fallbackMap,
      isAiGenerated: false,
      usedFallback: true,
    };
  }
}

export async function interpretCheckAnswerWithSaathi(params: {
  answerText: string;
  questionText: string;
  language: Language;
}): Promise<{answer: TriStateSign; isAiGenerated: boolean; usedFallback: boolean}> {
  const scrubbed = stripPersonalData(params.answerText);
  const offlineVal = interpretFreeformAnswerOffline(scrubbed);

  if (!scrubbed) {
    return {answer: 'unsure', isAiGenerated: false, usedFallback: true};
  }

  try {
    const data = await fetchJsonWithTimeoutAndRetry<{answer?: string}>(
      '/api/triage/interpret-answer',
      {
        answerText: scrubbed,
        questionText: params.questionText,
        language: params.language,
      },
    );

    if (
      data.answer === 'yes' ||
      data.answer === 'no' ||
      data.answer === 'unsure'
    ) {
      return {answer: data.answer, isAiGenerated: true, usedFallback: false};
    }

    return {answer: offlineVal, isAiGenerated: false, usedFallback: true};
  } catch {
    return {answer: offlineVal, isAiGenerated: false, usedFallback: true};
  }
}
