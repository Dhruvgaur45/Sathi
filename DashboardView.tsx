import {useState} from 'react';
import {Download, Sparkles} from 'lucide-react';
import {buildDashboardCsv, computeDashboardMetrics} from '../lib/storage';
import type {CaseRecord, DailyOutcomeCount, Language} from '../lib/types';
import {
  getCareNavigationGuidance,
  type SafeAiTextResult,
} from '../services/geminiService';
import {AiBadge} from './AiBadge';

interface DashboardViewProps {
  lang: Language;
  cases: CaseRecord[];
  dailyCounts: DailyOutcomeCount[];
}

export function DashboardView({
  lang,
  cases,
  dailyCounts,
}: DashboardViewProps) {
  const [aiSummary, setAiSummary] = useState<SafeAiTextResult | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const metrics = computeDashboardMetrics(cases, dailyCounts);
  const maxDayTotal = Math.max(
    1,
    ...dailyCounts.map((d) => d.red + d.amber + d.green),
  );

  const handleExportCsv = () => {
    const csv = buildDashboardCsv(cases, dailyCounts);
    const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'saathi-anonymous-metrics.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleGenerateTrendSummary = async () => {
    setAiLoading(true);
    const fallbackText =
      lang === 'hi'
        ? `इस सप्ताह कुल ${metrics.totalRed} लाल (तुरंत 108), ${metrics.totalAmber} पीले (आज केंद्र जाएँ), और ${metrics.totalGreen} हरे मामले दर्ज हुए। ${metrics.uncertaintySharePct}% मामले "पता नहीं" जवाब से सुरक्षित रूप से ऊपर बढ़ाए गए।`
        : `This week logged ${metrics.totalRed} RED (call 108), ${metrics.totalAmber} AMBER (go today), and ${metrics.totalGreen} GREEN cases. ${metrics.uncertaintySharePct}% were safely escalated from uncertain answers for ASHA review.`;

    const res = await getCareNavigationGuidance({
      topic: 'Anonymous village care-navigation weekly summary',
      context: `Counts: RED=${metrics.totalRed}, AMBER=${metrics.totalAmber}, GREEN=${metrics.totalGreen}, avgTimeToCareMins=${metrics.avgTimeMins}, uncertaintyEscalationShare=${metrics.uncertaintySharePct}%. Do not mention any patient or village names.`,
      language: lang,
      fallbackText,
    });
    setAiSummary(res);
    setAiLoading(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#23170F]">
            {lang === 'hi' ? 'ग्राम स्वास्थ्य डैशबोर्ड (गुमनाम डेटा)' : 'Village Care Dashboard'}
          </h1>
          <p className="text-sm text-[#5C4738]">
            {lang === 'hi'
              ? 'कोई व्यक्तिगत डेटा संग्रहित नहीं होता — केवल कुल संख्या और मार्गदर्शन परिणाम।'
              : 'Zero personal data stored — anonymous triage counts and uncertainty escalations only.'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#23170F] hover:bg-[#3F2E21] text-white font-bold px-5 py-3 text-sm min-h-[46px] self-start sm:self-auto whitespace-nowrap"
        >
          <Download className="w-4 h-4" />
          {lang === 'hi' ? 'CSV डाउनलोड करें' : 'Export CSV'}
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="rounded-2xl border border-[#B91C1C]/30 bg-[#FEF2F2] p-4">
          <p className="text-xs font-bold text-[#991B1B]">
            {lang === 'hi' ? 'लाल · तुरंत (RED)' : 'RED · Go now'}
          </p>
          <p className="mt-1 text-3xl font-extrabold text-[#B91C1C] font-mono-tabular">
            {metrics.totalRed}
          </p>
        </div>

        <div className="rounded-2xl border border-[#D99B00]/40 bg-[#FFFBEB] p-4">
          <p className="text-xs font-bold text-[#92400E]">
            {lang === 'hi' ? 'पीला · आज (AMBER)' : 'AMBER · Go today'}
          </p>
          <p className="mt-1 text-3xl font-extrabold text-[#B45309] font-mono-tabular">
            {metrics.totalAmber}
          </p>
        </div>

        <div className="rounded-2xl border border-[#2B7A4B]/30 bg-[#ECFDF5] p-4">
          <p className="text-xs font-bold text-[#1E5B37]">
            {lang === 'hi' ? 'हरा · इस सप्ताह (GREEN)' : 'GREEN · This week'}
          </p>
          <p className="mt-1 text-3xl font-extrabold text-[#2B7A4B] font-mono-tabular">
            {metrics.totalGreen}
          </p>
        </div>

        <div className="rounded-2xl border border-[#784822]/20 bg-white p-4">
          <p className="text-xs font-bold text-[#5C4738]">
            {lang === 'hi' ? 'औसत पहुँच समय' : 'Avg time to care'}
          </p>
          <p className="mt-1 text-3xl font-extrabold text-[#23170F] font-mono-tabular">
            {metrics.avgTimeMins}m
          </p>
        </div>

        <div className="col-span-2 lg:col-span-1 rounded-2xl border border-[#784822]/20 bg-white p-4">
          <p className="text-xs font-bold text-[#5C4738]">
            {lang === 'hi'
              ? 'अनिश्चितता से बढ़े मामले'
              : 'Escalated by uncertainty'}
          </p>
          <p className="mt-1 text-3xl font-extrabold text-[#C4512C] font-mono-tabular">
            {metrics.uncertaintySharePct}%
          </p>
        </div>
      </div>

      {/* Cases Per Day SVG Chart */}
      <section className="rounded-3xl border border-[#784822]/20 bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold text-[#23170F]">
            {lang === 'hi' ? 'प्रतिदिन मामले (पिछले 7 दिन)' : 'Cases per Day (Last 7 Days)'}
          </h2>
          <div className="flex items-center gap-4 text-xs font-bold text-[#5C4738]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-[#B91C1C]" /> RED
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-[#F2B705]" /> AMBER
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-[#2B7A4B]" /> GREEN
            </span>
          </div>
        </div>

        <div className="w-full overflow-x-auto">
          <div className="min-w-[460px] grid grid-cols-7 gap-3 items-end h-56 pt-6 pb-2 border-b border-[#784822]/15">
            {dailyCounts.map((day) => {
              const total = day.red + day.amber + day.green;
              const redH = Math.round((day.red / maxDayTotal) * 160);
              const amberH = Math.round((day.amber / maxDayTotal) * 160);
              const greenH = Math.round((day.green / maxDayTotal) * 160);
              return (
                <div
                  key={day.dateLabel}
                  className="flex flex-col items-center justify-end gap-1.5 h-full"
                >
                  <span className="text-xs font-bold text-[#5C4738] font-mono-tabular">
                    {total}
                  </span>
                  <div className="w-10 sm:w-12 flex flex-col-reverse rounded-t-lg overflow-hidden">
                    {day.green > 0 && (
                      <div
                        style={{height: `${Math.max(6, greenH)}px`}}
                        className="bg-[#2B7A4B] w-full"
                        title={`GREEN: ${day.green}`}
                      />
                    )}
                    {day.amber > 0 && (
                      <div
                        style={{height: `${Math.max(6, amberH)}px`}}
                        className="bg-[#F2B705] w-full"
                        title={`AMBER: ${day.amber}`}
                      />
                    )}
                    {day.red > 0 && (
                      <div
                        style={{height: `${Math.max(6, redH)}px`}}
                        className="bg-[#B91C1C] w-full"
                        title={`RED: ${day.red}`}
                      />
                    )}
                  </div>
                  <span className="text-xs font-bold text-[#23170F]">
                    {day.dateLabel}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* AI Anonymous Summary */}
      <section className="rounded-3xl border border-[#784822]/20 bg-white p-5 sm:p-6 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-[#23170F]">
              {lang === 'hi'
                ? 'साप्ताहिक मार्गदर्शक सारांश (गुमनाम)'
                : 'Weekly Care-Navigation Summary'}
            </h2>
            <p className="text-xs text-[#5C4738]">
              {lang === 'hi'
                ? 'केवल कुल गुमनाम संख्याओं से सरल सारांश तैयार करता है।'
                : 'Summarizes anonymous outcome counts only—zero personal data.'}
            </p>
          </div>
          <button
            type="button"
            disabled={aiLoading}
            onClick={handleGenerateTrendSummary}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#F2B705] hover:bg-[#D99B00] text-[#23170F] font-bold px-4 py-2.5 text-sm min-h-[44px] self-start sm:self-auto disabled:opacity-60"
          >
            <Sparkles className="w-4 h-4" />
            {lang === 'hi' ? 'AI सारांश बनाएँ' : 'Generate AI Summary'}
          </button>
        </div>

        {(aiLoading || aiSummary) && (
          <div className="rounded-2xl border border-[#784822]/15 bg-[#FBF7EE] p-4 space-y-1.5">
            <AiBadge
              lang={lang}
              isLoading={aiLoading}
              isAiGenerated={aiSummary?.isAiGenerated}
              usedFallback={aiSummary?.usedFallback}
            />
            {aiSummary && (
              <p className="text-sm text-[#23170F] leading-relaxed">
                {aiSummary.text}
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
