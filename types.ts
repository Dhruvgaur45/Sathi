export type Language = 'hi' | 'en';

export type TabId =
  | 'home'
  | 'check'
  | 'result'
  | 'find_care'
  | 'worker'
  | 'dashboard'
  | 'learn'
  | 'idea';

export type PatientGroup = 'child_under_5' | 'adult' | 'elder' | 'pregnant';

export type AnswerValue = 'yes' | 'no' | 'unknown';

export type DurationValue = '1_day' | '2_days' | '3_plus' | 'unknown';

export type TriageLevel = 'RED' | 'AMBER' | 'GREEN';

export interface TriageInput {
  patientGroup: PatientGroup;
  ageYears?: string;
  spokenText?: string;
  selectedSymptomIds: string[];
  extractedDangerSigns: string[];
  answers: Record<string, AnswerValue | DurationValue>;
}

export interface CheckPrefill {
  patientGroup: PatientGroup;
  spokenText: string;
  extractedSigns: string[];
  selectedIcons: string[];
  replyText?: string;
  detectedLanguage?: 'hi' | 'hinglish' | 'en';
}

export interface TriageResult {
  level: TriageLevel;
  labelHi: string;
  labelEn: string;
  actionHi: string;
  actionEn: string;
  workerHi: string;
  workerEn: string;
  reasonHi: string;
  reasonEn: string;
  disclaimerHi: string;
  disclaimerEn: string;
  escalatedDueToUncertainty: boolean;
  flaggedForAsha: boolean;
  triggeredReasons: string[];
}

export type FacilityLevel = 'ASHA' | 'Sub-Centre' | 'PHC' | 'CHC' | 'Hospital';

export interface Facility {
  id: string;
  level: FacilityLevel;
  nameHi: string;
  nameEn: string;
  distanceKm: number;
  travelMins: number;
  hoursHi: string;
  hoursEn: string;
  phone: string;
  servicesHi: string;
  servicesEn: string;
  mapX: number;
  mapY: number;
}

export type CaseStatus = 'new_alert' | 'seen' | 'referred' | 'closed';

export interface CaseRecord {
  id: string;
  createdAt: string;
  patientGroup: PatientGroup;
  level: TriageLevel;
  reasonHi: string;
  reasonEn: string;
  escalatedDueToUncertainty: boolean;
  flaggedForAsha: boolean;
  status: CaseStatus;
  ashaNote: string;
  timeToCareMins: number;
}

export interface DailyOutcomeCount {
  dateLabel: string;
  red: number;
  amber: number;
  green: number;
}

export interface LearnCard {
  id: string;
  category: 'danger' | 'roles';
  titleHi: string;
  titleEn: string;
  pointsHi: string[];
  pointsEn: string[];
  urgentLevel?: TriageLevel;
}
