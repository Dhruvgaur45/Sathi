import rules from '../data/triage-rules.json';
import type {
  AnswerValue,
  DurationValue,
  PatientGroup,
  TriageInput,
  TriageLevel,
  TriageResult,
} from './types';

export interface RuleQuestion {
  id: string;
  kind: 'yesno' | 'duration';
  critical: boolean;
  groups: PatientGroup[];
  questionHi: string;
  questionEn: string;
  reasonRedHi?: string;
  reasonRedEn?: string;
  reasonAmberHi?: string;
  reasonAmberEn?: string;
}

export function getQuestionsForGroup(group: PatientGroup): RuleQuestion[] {
  return (rules.questions as RuleQuestion[]).filter((q) =>
    q.groups.includes(group),
  );
}

const OFFLINE_KEYWORD_MAP: Array<{sign: string; patterns: RegExp[]}> = [
  {
    sign: 'breathing_trouble',
    patterns: [
      /breath/i,
      /fast breathing/i,
      /chest/i,
      /\bsaans\b/i,
      /\bsans\b/i,
      /dam phool/i,
      /साँस/,
      /सांस/,
      /दम/,
      /हॉफ/,
      /तेज़ साँस/,
    ],
  },
  {
    sign: 'fits_unconscious',
    patterns: [
      /fit/i,
      /seizure/i,
      /convulsion/i,
      /unconscious/i,
      /faint/i,
      /behosh/i,
      /jhatk/i,
      /daura/i,
      /झटके/,
      /बेहोश/,
      /दौरा/,
      /मूर्छा/,
    ],
  },
  {
    sign: 'heavy_bleeding',
    patterns: [
      /bleed/i,
      /blood/i,
      /khoon/i,
      /khun/i,
      /खून/,
      /रक्त/,
    ],
  },
  {
    sign: 'unable_to_drink',
    patterns: [
      /not drinking/i,
      /unable to drink/i,
      /cannot drink/i,
      /not feeding/i,
      /vomit/i,
      /ulti/i,
      /pi nahi/i,
      /पी नहीं/,
      /दूध नहीं/,
      /उल्टी/,
    ],
  },
  {
    sign: 'pregnancy_danger',
    patterns: [
      /pregnan/i,
      /blur/i,
      /swelling/i,
      /baby not moving/i,
      /garbh/i,
      /sujan/i,
      /dhundhla/i,
      /गर्भवती/,
      /सूजन/,
      /धुंधला/,
      /बच्चे की हलचल/,
    ],
  },
  {
    sign: 'injury_or_burn',
    patterns: [
      /burn/i,
      /wound/i,
      /fracture/i,
      /bite/i,
      /snake/i,
      /injury/i,
      /chot/i,
      /ghav/i,
      /saanp/i,
      /चोट/,
      /जल/,
      /घाव/,
      /हड्डी/,
      /साँप/,
      /काट/,
    ],
  },
  {
    sign: 'has_fever',
    patterns: [/fever/i, /hot/i, /bukhar/i, /bukhaar/i, /बुखार/, /तेज़ बुखार/, /गरम/],
  },
];

export function extractDangerSignsOffline(text: string): string[] {
  if (!text || !text.trim()) return [];
  const found = new Set<string>();
  for (const item of OFFLINE_KEYWORD_MAP) {
    if (item.patterns.some((rx) => rx.test(text))) {
      found.add(item.sign);
    }
  }
  return Array.from(found);
}

function escalateLevel(level: TriageLevel): TriageLevel {
  if (level === 'GREEN') return 'AMBER';
  if (level === 'AMBER') return 'RED';
  return 'RED';
}

export function evaluateTriage(input: TriageInput): TriageResult {
  const {patientGroup, selectedSymptomIds, extractedDangerSigns, answers} = input;
  const questions = getQuestionsForGroup(patientGroup);

  let baseLevel: TriageLevel = 'GREEN';
  const triggeredReasons: string[] = [];
  let reasonHi = 'हल्के लक्षण हैं; इस सप्ताह आशा दीदी या ANM से मिलना पर्याप्त है।';
  let reasonEn = 'Mild symptoms so far; meeting ASHA or ANM this week is recommended.';

  // 1. Check critical symptom icons and extracted danger signs
  const redIconSet = new Set(
    rules.symptomIcons
      .filter((s) => s.dangerTier === 'red')
      .map((s) => s.id),
  );
  const amberIconSet = new Set(
    rules.symptomIcons
      .filter((s) => s.dangerTier === 'amber')
      .map((s) => s.id),
  );

  const criticalSignIds = new Set([
    'breathing_trouble',
    'fits_unconscious',
    'heavy_bleeding',
    'unable_to_drink',
    'pregnancy_danger',
    'severe_injury',
  ]);

  for (const iconId of selectedSymptomIds) {
    if (redIconSet.has(iconId)) {
      baseLevel = 'RED';
      triggeredReasons.push(`icon:${iconId}`);
    } else if (amberIconSet.has(iconId) && baseLevel === 'GREEN') {
      baseLevel = 'AMBER';
      triggeredReasons.push(`icon:${iconId}`);
    }
  }

  for (const sign of extractedDangerSigns) {
    if (criticalSignIds.has(sign)) {
      baseLevel = 'RED';
      triggeredReasons.push(`voice:${sign}`);
    } else if (sign === 'injury_or_burn') {
      // Serious injury/burn escalates to at least AMBER, and RED if critical/child/elder/pregnant
      baseLevel = patientGroup === 'child_under_5' || patientGroup === 'pregnant' ? 'RED' : (baseLevel === 'GREEN' ? 'AMBER' : baseLevel);
      triggeredReasons.push(`voice:${sign}`);
    } else if (sign === 'has_fever' && baseLevel === 'GREEN') {
      baseLevel = 'AMBER';
      triggeredReasons.push(`voice:${sign}`);
    }
  }

  // 2. Check hard-coded question answers
  let unknownCount = 0;
  let hasCriticalUnknown = false;

  for (const q of questions) {
    const ans = answers[q.id];
    if (!ans) continue;

    if (q.kind === 'yesno') {
      const yn = ans as AnswerValue;
      if (yn === 'yes') {
        triggeredReasons.push(q.id);
        if (q.critical) {
          baseLevel = 'RED';
          reasonHi = q.reasonRedHi ?? reasonHi;
          reasonEn = q.reasonRedEn ?? reasonEn;
        } else if (q.id === 'injury_or_burn') {
          baseLevel = 'RED';
          reasonHi = q.reasonRedHi ?? reasonHi;
          reasonEn = q.reasonRedEn ?? reasonEn;
        } else if (q.id === 'has_fever') {
          if (baseLevel === 'GREEN') {
            baseLevel = 'AMBER';
            reasonHi = q.reasonAmberHi ?? reasonHi;
            reasonEn = q.reasonAmberEn ?? reasonEn;
          }
        }
      } else if (yn === 'unknown') {
        unknownCount += 1;
        if (q.critical) {
          hasCriticalUnknown = true;
        }
        triggeredReasons.push(`unknown:${q.id}`);
      }
    } else if (q.kind === 'duration') {
      const dur = ans as DurationValue;
      if (dur === '3_plus') {
        triggeredReasons.push('duration:3_plus');
        if (baseLevel === 'GREEN') {
          baseLevel = 'AMBER';
          reasonHi = q.reasonAmberHi ?? reasonHi;
          reasonEn = q.reasonAmberEn ?? reasonEn;
        }
      } else if (dur === 'unknown') {
        unknownCount += 1;
        triggeredReasons.push('unknown:duration_days');
      }
    }
  }

  // Child under 5 or pregnant woman with fever lasting 3+ days -> RED
  if (
    (patientGroup === 'child_under_5' || patientGroup === 'pregnant') &&
    answers['has_fever'] === 'yes' &&
    answers['duration_days'] === '3_plus'
  ) {
    baseLevel = 'RED';
    reasonHi =
      patientGroup === 'child_under_5'
        ? 'छोटे बच्चे में 3 या अधिक दिनों से बुखार तुरंत डॉक्टर को दिखाना ज़रूरी है।'
        : 'गर्भावस्था में 3 या अधिक दिनों से बुखार तुरंत जाँच का संकेत है।';
    reasonEn =
      patientGroup === 'child_under_5'
        ? 'Fever lasting 3+ days in a child under 5 needs immediate hospital check-up.'
        : 'Fever lasting 3+ days during pregnancy needs immediate care.';
  }

  // Set default reasons if triggered by icons/voice without specific question reason
  if (baseLevel === 'RED' && triggeredReasons.some((r) => r.includes('breathing'))) {
    reasonHi = 'साँस लेने में तकलीफ़ या तेज़ साँस एक गंभीर संकेत है।';
    reasonEn = 'Fast or troubled breathing needs immediate emergency care.';
  } else if (baseLevel === 'AMBER' && reasonHi.startsWith('हल्के')) {
    reasonHi = 'इन लक्षणों की आज ही उप-स्वास्थ्य केंद्र या PHC में जाँच कराना सुरक्षित है।';
    reasonEn = 'These signs should be checked today at the Sub-Centre or PHC.';
  }

  // 3. Uncertainty ("don't know") upward escalation rule
  let finalLevel: TriageLevel = baseLevel;
  let escalatedDueToUncertainty = false;

  if (unknownCount > 0 && finalLevel !== 'RED') {
    finalLevel = escalateLevel(finalLevel);
    if (hasCriticalUnknown && unknownCount >= 2) {
      finalLevel = 'RED';
    }
    escalatedDueToUncertainty = true;
    reasonHi =
      finalLevel === 'RED'
        ? 'कुछ ज़रूरी सवालों का पक्का पता न होने के कारण सुरक्षा के लिए तुरंत 108/PHC जाना ज़रूरी है।'
        : 'कुछ लक्षण स्पष्ट न होने के कारण सुरक्षा के लिए आज ही स्वास्थ्य केंद्र दिखाना ज़रूरी है।';
    reasonEn =
      finalLevel === 'RED'
        ? 'Because key warning signs are uncertain, go immediately to be safe.'
        : 'Because one or more answers were "Don\'t know", we escalated this to be checked today.';
  }

  const flaggedForAsha = unknownCount > 0 || finalLevel !== 'GREEN';
  const levelConfig = rules.levels[finalLevel];

  return {
    level: finalLevel,
    labelHi: levelConfig.labelHi,
    labelEn: levelConfig.labelEn,
    actionHi: levelConfig.actionHi,
    actionEn: levelConfig.actionEn,
    workerHi: levelConfig.workerHi,
    workerEn: levelConfig.workerEn,
    reasonHi,
    reasonEn,
    disclaimerHi: rules.disclaimer.hi,
    disclaimerEn: rules.disclaimer.en,
    escalatedDueToUncertainty,
    flaggedForAsha,
    triggeredReasons,
  };
}
