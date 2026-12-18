import {SEED_CASES, SEED_DAILY_COUNTS} from '../data/sampleData';
import type {CaseRecord, CaseStatus, DailyOutcomeCount, PatientGroup, TriageResult} from './types';

const CASES_KEY = 'saathi_anon_cases_v1';
const DAILY_KEY = 'saathi_anon_daily_v1';

interface SafeStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getStorage(): SafeStorage | null {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

export function loadCases(): CaseRecord[] {
  const store = getStorage();
  if (!store) return [...SEED_CASES];
  try {
    const raw = store.getItem(CASES_KEY);
    if (!raw) {
      store.setItem(CASES_KEY, JSON.stringify(SEED_CASES));
      return [...SEED_CASES];
    }
    const parsed = JSON.parse(raw) as CaseRecord[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : [...SEED_CASES];
  } catch {
    return [...SEED_CASES];
  }
}

export function saveCases(cases: CaseRecord[]): void {
  const store = getStorage();
  if (!store) return;
  try {
    store.setItem(CASES_KEY, JSON.stringify(cases));
  } catch {
    // Ignore quota errors in restricted browsers
  }
}

export function loadDailyCounts(): DailyOutcomeCount[] {
  const store = getStorage();
  if (!store) return [...SEED_DAILY_COUNTS];
  try {
    const raw = store.getItem(DAILY_KEY);
    if (!raw) {
      store.setItem(DAILY_KEY, JSON.stringify(SEED_DAILY_COUNTS));
      return [...SEED_DAILY_COUNTS];
    }
    const parsed = JSON.parse(raw) as DailyOutcomeCount[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : [...SEED_DAILY_COUNTS];
  } catch {
    return [...SEED_DAILY_COUNTS];
  }
}

export function saveDailyCounts(counts: DailyOutcomeCount[]): void {
  const store = getStorage();
  if (!store) return;
  try {
    store.setItem(DAILY_KEY, JSON.stringify(counts));
  } catch {
    // Ignore quota errors
  }
}

export function recordAnonymousOutcome(
  patientGroup: PatientGroup,
  result: TriageResult,
  asAlert = false,
): {cases: CaseRecord[]; daily: DailyOutcomeCount[]; newCaseId: string} {
  const cases = loadCases();
  const daily = loadDailyCounts();

  const nextNum = 205 + cases.length;
  const newCaseId = `CASE-${nextNum}`;

  const defaultTime =
    result.level === 'RED' ? 20 : result.level === 'AMBER' ? 40 : 110;

  const newCase: CaseRecord = {
    id: newCaseId,
    createdAt: new Date().toISOString(),
    patientGroup,
    level: result.level,
    reasonHi: result.reasonHi,
    reasonEn: result.reasonEn,
    escalatedDueToUncertainty: result.escalatedDueToUncertainty,
    flaggedForAsha: result.flaggedForAsha,
    status: asAlert ? 'new_alert' : 'seen',
    ashaNote: '',
    timeToCareMins: defaultTime,
  };

  const updatedCases = [newCase, ...cases].slice(0, 100);
  const updatedDaily = daily.map((day, idx) => {
    if (idx !== daily.length - 1) return day;
    return {
      ...day,
      red: day.red + (result.level === 'RED' ? 1 : 0),
      amber: day.amber + (result.level === 'AMBER' ? 1 : 0),
      green: day.green + (result.level === 'GREEN' ? 1 : 0),
    };
  });

  saveCases(updatedCases);
  saveDailyCounts(updatedDaily);

  return {cases: updatedCases, daily: updatedDaily, newCaseId};
}

export function updateCaseRecord(
  caseId: string,
  patch: {status?: CaseStatus; ashaNote?: string},
): CaseRecord[] {
  const cases = loadCases();
  const updated = cases.map((c) =>
    c.id === caseId
      ? {
          ...c,
          status: patch.status ?? c.status,
          ashaNote: patch.ashaNote !== undefined ? patch.ashaNote : c.ashaNote,
        }
      : c,
  );
  saveCases(updated);
  return updated;
}

export function computeDashboardMetrics(
  cases: CaseRecord[],
  daily: DailyOutcomeCount[],
) {
  const totalRed = daily.reduce((sum, d) => sum + d.red, 0);
  const totalAmber = daily.reduce((sum, d) => sum + d.amber, 0);
  const totalGreen = daily.reduce((sum, d) => sum + d.green, 0);
  const totalAll = totalRed + totalAmber + totalGreen;

  const avgTimeMins =
    cases.length > 0
      ? Math.round(
          cases.reduce((sum, c) => sum + c.timeToCareMins, 0) / cases.length,
        )
      : 34;

  const uncertainCount = cases.filter((c) => c.escalatedDueToUncertainty).length;
  const uncertaintySharePct =
    cases.length > 0 ? Math.round((uncertainCount / cases.length) * 100) : 0;

  return {
    totalRed,
    totalAmber,
    totalGreen,
    totalAll,
    avgTimeMins,
    uncertaintySharePct,
    uncertainCount,
  };
}

export function buildDashboardCsv(
  cases: CaseRecord[],
  daily: DailyOutcomeCount[],
): string {
  const header = 'record_type,label,red_or_group,amber_or_level,green_or_uncertain_escalated,status,time_to_care_mins';
  const dailyRows = daily.map(
    (d) => `daily_summary,${d.dateLabel},${d.red},${d.amber},${d.green},aggregated,`,
  );
  const caseRows = cases.map(
    (c) =>
      `anonymous_case,${c.id},${c.patientGroup},${c.level},${c.escalatedDueToUncertainty ? 'yes' : 'no'},${c.status},${c.timeToCareMins}`,
  );
  return [header, ...dailyRows, ...caseRows].join('\n');
}
