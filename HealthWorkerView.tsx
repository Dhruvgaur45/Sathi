import {useState} from 'react';
import {
  BellRing,
  CheckCircle2,
  Filter,
  Lock,
  ShieldCheck,
  Sparkles,
  Unlock,
} from 'lucide-react';
import type {CaseRecord, CaseStatus, Language} from '../lib/types';
import {
  getCareNavigationGuidance,
  type SafeAiTextResult,
} from '../services/geminiService';
import {AiBadge} from './AiBadge';

interface HealthWorkerViewProps {
  lang: Language;
  cases: CaseRecord[];
  onUpdateCase: (caseId: string, patch: {status?: CaseStatus; ashaNote?: string}) => void;
}

const DEMO_PIN = '1234';

export function HealthWorkerView({
  lang,
  cases,
  onUpdateCase,
}: HealthWorkerViewProps) {
  const [unlocked, setUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState(false);
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [aiDrafts, setAiDrafts] = useState<Record<string, SafeAiTextResult>>({});
  const [aiLoadingId, setAiLoadingId] = useState<string | null>(null);

  const handleDraftReminder = async (c: CaseRecord) => {
    setAiLoadingId(c.id);
    const fallbackText =
      lang === 'hi'
        ? c.level === 'RED'
          ? 'तुरंत परिवार से संपर्क कर 108 व PHC पहुँचने की पुष्टि करें।'
          : c.escalatedDueToUncertainty
            ? 'परिवार ने "पता नहीं" चुना था—कृपया आज मिलकर लक्षण और केंद्र जाने की स्थिति जाँचें।'
            : 'आशा/ANM फॉलो-अप करें और सही स्वास्थ्य केंद्र जाने की याद दिलाएँ।'
        : c.level === 'RED'
          ? 'Follow up promptly to confirm the family reached 108 or the nearest hospital.'
          : c.escalatedDueToUncertainty
            ? 'Family answered "Don\'t know"—check in today to clarify warning signs and guide them to care.'
            : 'Follow up kindly to remind the family to visit the recommended health worker or clinic.';

    const res = await getCareNavigationGuidance({
      topic: 'Anonymous ASHA worker follow-up reminder note',
      context: `Patient group: ${c.patientGroup}, triage level: ${c.level}, uncertainty escalation: ${c.escalatedDueToUncertainty ? 'yes' : 'no'}, reason: ${c.reasonEn}. Do not diagnose or suggest medicine.`,
      language: lang,
      fallbackText,
    });
    setAiDrafts((prev) => ({...prev, [c.id]: res}));
    setAiLoadingId(null);
  };

  const handlePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.trim() === DEMO_PIN) {
      setUnlocked(true);
      setPinError(false);
      setPinInput('');
    } else {
      setPinError(true);
    }
  };

  if (!unlocked) {
    return (
      <div className="max-w-md mx-auto rounded-3xl border border-[#784822]/20 bg-white p-6 sm:p-8 space-y-5 shadow-sm">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#C4512C]/15 text-[#C4512C]">
            <Lock className="w-6 h-6" />
          </span>
          <div>
            <h1 className="text-xl font-extrabold text-[#23170F]">
              {lang === 'hi' ? 'आशा कार्यकर्ता मोड' : 'Health Worker Mode'}
            </h1>
            <p className="text-xs text-[#5C4738]">
              {lang === 'hi' ? 'डेमो PIN: 1234 दर्ज करें' : 'Enter demo PIN: 1234'}
            </p>
          </div>
        </div>

        <form onSubmit={handlePinSubmit} className="space-y-4">
          <div>
            <label htmlFor="asha-pin" className="block text-sm font-bold text-[#23170F] mb-1.5">
              {lang === 'hi' ? '4-अंकों का PIN' : '4-Digit PIN'}
            </label>
            <input
              id="asha-pin"
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={pinInput}
              onChange={(e) => {
                setPinInput(e.target.value);
                setPinError(false);
              }}
              placeholder="1234"
              className="w-full rounded-xl border border-[#784822]/25 bg-[#FBF7EE] px-4 py-3 text-lg font-mono-tabular tracking-widest text-[#23170F] focus:outline-none focus:ring-2 focus:ring-[#C4512C]"
            />
          </div>

          {pinError && (
            <p className="text-sm font-semibold text-[#B91C1C]">
              {lang === 'hi' ? 'गलत PIN — डेमो के लिए 1234 उपयोग करें।' : 'Incorrect PIN — use demo PIN 1234.'}
            </p>
          )}

          <button
            type="submit"
            className="w-full rounded-2xl bg-[#C4512C] hover:bg-[#A83E1D] text-white font-bold py-3.5 px-5 min-h-[50px]"
          >
            {lang === 'hi' ? 'खोलें (Unlock)' : 'Unlock ASHA View'}
          </button>
        </form>
      </div>
    );
  }

  const incomingAlerts = cases.filter((c) => c.status === 'new_alert');
  const displayedCases = flaggedOnly
    ? cases.filter((c) => c.escalatedDueToUncertainty)
    : cases;

  const levelStyles = (level: CaseRecord['level']) => {
    if (level === 'RED') return 'bg-[#B91C1C] text-white';
    if (level === 'AMBER') return 'bg-[#F2B705] text-[#23170F]';
    return 'bg-[#2B7A4B] text-white';
  };

  const groupLabel = (group: CaseRecord['patientGroup']) => {
    const map: Record<CaseRecord['patientGroup'], {hi: string; en: string}> = {
      child_under_5: {hi: 'बच्चा (<5 वर्ष)', en: 'Child (<5y)'},
      adult: {hi: 'वयस्क', en: 'Adult'},
      elder: {hi: 'बुज़ुर्ग', en: 'Elder'},
      pregnant: {hi: 'गर्भवती महिला', en: 'Pregnant'},
    };
    return lang === 'hi' ? map[group].hi : map[group].en;
  };

  const statusLabel = (st: CaseStatus) => {
    const map: Record<CaseStatus, {hi: string; en: string}> = {
      new_alert: {hi: 'नया अलर्ट', en: 'New Alert'},
      seen: {hi: 'देखा गया (Seen)', en: 'Seen'},
      referred: {hi: 'रेफर (Referred)', en: 'Referred'},
      closed: {hi: 'पूर्ण (Closed)', en: 'Closed'},
    };
    return lang === 'hi' ? map[st].hi : map[st].en;
  };

  return (
    <div className="space-y-5">
      {/* Header + Lock + Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#784822]/20 bg-white p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <ShieldCheck className="w-7 h-7 text-[#2B7A4B] shrink-0" />
          <div>
            <h1 className="text-xl font-extrabold text-[#23170F]">
              {lang === 'hi' ? 'आशा कार्यकर्ता समीक्षा सूची' : 'Health Worker Mode (ASHA)'}
            </h1>
            <p className="text-xs text-[#5C4738]">
              {lang === 'hi'
                ? 'सभी मामले बिना नाम के हैं। "पता नहीं" वाले मामलों की प्राथमिकता से जाँच करें।'
                : 'Anonymous case queue. Prioritize cases escalated from "Don\'t know" answers.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={flaggedOnly}
            onClick={() => setFlaggedOnly(!flaggedOnly)}
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-bold min-h-[44px] ${
              flaggedOnly
                ? 'border-[#D99B00] bg-[#F2B705] text-[#23170F]'
                : 'border-[#784822]/20 bg-[#FBF7EE] text-[#23170F]'
            }`}
          >
            <Filter className="w-4 h-4" />
            {lang === 'hi'
              ? 'फ्लैग किए मामले ("पता नहीं")'
              : 'Review flagged cases'}
          </button>

          <button
            type="button"
            onClick={() => setUnlocked(false)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#784822]/20 bg-white px-3 py-2 text-xs font-bold text-[#5C4738] min-h-[44px]"
          >
            <Unlock className="w-4 h-4" />
            {lang === 'hi' ? 'लॉक करें' : 'Lock'}
          </button>
        </div>
      </div>

      {/* Incoming Alerts Banner */}
      {incomingAlerts.length > 0 && (
        <div className="rounded-2xl border border-[#B91C1C]/40 bg-[#FEF2F2] p-4 flex items-center gap-3">
          <BellRing className="w-5 h-5 text-[#B91C1C] shrink-0" />
          <p className="text-sm font-bold text-[#991B1B]">
            {lang === 'hi'
              ? `${incomingAlerts.length} नए पारिवारिक अलर्ट तुरंत संपर्क की प्रतीक्षा में हैं।`
              : `${incomingAlerts.length} incoming family alert(s) waiting for ASHA follow-up.`}
          </p>
        </div>
      )}

      {/* Case List */}
      {displayedCases.length === 0 ? (
        <div className="rounded-2xl border border-[#784822]/20 bg-white p-8 text-center text-sm text-[#5C4738]">
          {lang === 'hi'
            ? 'इस फ़िल्टर में कोई मामला नहीं है।'
            : 'No cases match this filter.'}
        </div>
      ) : (
        <div className="space-y-4">
          {displayedCases.map((c) => {
            const draft = noteDrafts[c.id] ?? c.ashaNote;
            return (
              <article
                key={c.id}
                className="rounded-2xl border border-[#784822]/20 bg-white p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2.5 text-sm">
                    <span
                      className={`rounded-lg px-2.5 py-1 text-xs font-extrabold ${levelStyles(c.level)}`}
                    >
                      {c.level}
                    </span>
                    <span className="font-mono-tabular font-bold text-[#23170F]">
                      {c.id}
                    </span>
                    <span aria-hidden="true" className="text-[#5C4738]">·</span>
                    <span className="font-semibold text-[#5C4738]">
                      {groupLabel(c.patientGroup)}
                    </span>
                    {c.escalatedDueToUncertainty && (
                      <>
                        <span aria-hidden="true" className="text-[#5C4738]">·</span>
                        <span className="text-xs font-bold text-[#B45309]">
                          {lang === 'hi'
                            ? 'फ्लैग: "पता नहीं" से बढ़ाया गया'
                            : 'Flagged: "Don\'t know" escalation'}
                        </span>
                      </>
                    )}
                  </div>

                  <span className="text-xs font-bold text-[#2B7A4B]">
                    {statusLabel(c.status)}
                  </span>
                </div>

                <p className="text-base font-bold text-[#23170F]">
                  {lang === 'hi' ? c.reasonHi : c.reasonEn}
                </p>

                {/* Status Action Buttons */}
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      {id: 'seen', hi: 'देखा गया (Seen)', en: 'Mark Seen'},
                      {id: 'referred', hi: 'रेफर किया (Referred)', en: 'Mark Referred'},
                      {id: 'closed', hi: 'बंद करें (Closed)', en: 'Mark Closed'},
                    ] as const
                  ).map((btn) => (
                    <button
                      key={btn.id}
                      type="button"
                      onClick={() => onUpdateCase(c.id, {status: btn.id})}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-bold min-h-[42px] transition-colors ${
                        c.status === btn.id
                          ? 'border-[#2B7A4B] bg-[#2B7A4B] text-white'
                          : 'border-[#784822]/20 bg-[#FBF7EE] text-[#23170F] hover:bg-[#F3EAD8]'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {lang === 'hi' ? btn.hi : btn.en}
                    </button>
                  ))}

                  <button
                    type="button"
                    disabled={aiLoadingId === c.id}
                    onClick={() => handleDraftReminder(c)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#D99B00]/50 bg-[#FFF8DC] hover:bg-[#F2B705] text-[#23170F] px-3.5 py-2 text-xs sm:text-sm font-bold min-h-[42px] transition-colors disabled:opacity-60"
                  >
                    <Sparkles className="w-4 h-4 text-[#C4512C]" />
                    {lang === 'hi'
                      ? 'फॉलो-अप संदेश (AI)'
                      : 'Draft Follow-up (AI)'}
                  </button>
                </div>

                {(aiLoadingId === c.id || aiDrafts[c.id]) && (
                  <div className="rounded-xl border border-[#784822]/15 bg-[#FBF7EE] p-3.5 space-y-1.5">
                    <AiBadge
                      lang={lang}
                      isLoading={aiLoadingId === c.id}
                      isAiGenerated={aiDrafts[c.id]?.isAiGenerated}
                      usedFallback={aiDrafts[c.id]?.usedFallback}
                    />
                    {aiDrafts[c.id] && (
                      <p className="text-sm text-[#23170F] leading-relaxed">
                        {aiDrafts[c.id].text}
                      </p>
                    )}
                  </div>
                )}

                {/* ASHA Note Field */}
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    aria-label={lang === 'hi' ? `${c.id} के लिए नोट` : `Note for ${c.id}`}
                    value={draft}
                    onChange={(e) =>
                      setNoteDrafts((prev) => ({...prev, [c.id]: e.target.value}))
                    }
                    placeholder={
                      lang === 'hi'
                        ? 'आशा नोट लिखें (बिना व्यक्तिगत नाम के)...'
                        : 'Add ASHA follow-up note (no personal names)...'
                    }
                    className="flex-1 rounded-xl border border-[#784822]/20 bg-[#FBF7EE] px-3.5 py-2.5 text-sm text-[#23170F]"
                  />
                  <button
                    type="button"
                    onClick={() => onUpdateCase(c.id, {ashaNote: draft})}
                    className="rounded-xl bg-[#23170F] hover:bg-[#3F2E21] text-white px-4 py-2.5 text-sm font-bold min-h-[44px] whitespace-nowrap"
                  >
                    {lang === 'hi' ? 'नोट सेव करें' : 'Save Note'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
