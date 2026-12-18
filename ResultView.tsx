import {useEffect, useState} from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Download,
  MessageCircle,
  PhoneCall,
  RotateCcw,
  ShieldAlert,
  Stethoscope,
  Volume2,
} from 'lucide-react';
import {SAMPLE_NUMBERS} from '../data/sampleData';
import {speakText, stopSpeaking} from '../lib/speech';
import type {Language, PatientGroup, TriageResult} from '../lib/types';
import {explainTriageResultWithSaathi} from '../services/geminiService';
import {AiBadge} from './AiBadge';

interface ResultViewProps {
  lang: Language;
  patientGroup: PatientGroup;
  result: TriageResult | null;
  onStartNewCheck: () => void;
  onAlertAsha: () => string;
  onOpenWorkerMode: () => void;
}

export function ResultView({
  lang,
  patientGroup,
  result,
  onStartNewCheck,
  onAlertAsha,
  onOpenWorkerMode,
}: ResultViewProps) {
  const [aiExplanation, setAiExplanation] = useState<string>('');
  const [loadingExplain, setLoadingExplain] = useState(false);
  const [isAiGenerated, setIsAiGenerated] = useState(false);
  const [usedFallback, setUsedFallback] = useState(false);
  const [alertSentId, setAlertSentId] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    setAlertSentId(null);
    setSavedToast(false);
    setIsAiGenerated(false);
    setUsedFallback(false);
    if (!result) return;

    const fallbackText =
      lang === 'hi'
        ? `${result.reasonHi} ${result.actionHi}`
        : `${result.reasonEn} ${result.actionEn}`;

    setAiExplanation(fallbackText);

    let cancelled = false;
    setLoadingExplain(true);

    explainTriageResultWithSaathi({
      result,
      patientGroup,
      language: lang,
    })
      .then((res) => {
        if (cancelled) return;
        setAiExplanation(res.text);
        setIsAiGenerated(res.isAiGenerated);
        setUsedFallback(res.usedFallback);
      })
      .finally(() => {
        if (!cancelled) setLoadingExplain(false);
      });

    return () => {
      cancelled = true;
      stopSpeaking();
    };
  }, [result, patientGroup, lang]);

  if (!result) {
    return (
      <div className="max-w-2xl mx-auto rounded-3xl border border-[#784822]/20 bg-white p-8 text-center space-y-4">
        <Stethoscope className="w-12 h-12 text-[#C4512C] mx-auto" />
        <h1 className="text-xl font-extrabold text-[#23170F]">
          {lang === 'hi'
            ? 'अभी कोई जाँच पूरी नहीं हुई है'
            : 'No check completed yet'}
        </h1>
        <p className="text-sm text-[#5C4738]">
          {lang === 'hi'
            ? 'सही स्वास्थ्य दरवाज़ा जानने के लिए पहले कुछ सरल सवालों के जवाब दें।'
            : 'Answer a few quick questions in the Check tab to see which care door to visit.'}
        </p>
        <button
          type="button"
          onClick={onStartNewCheck}
          className="inline-flex items-center justify-center rounded-2xl bg-[#C4512C] text-white font-bold px-6 py-3.5 min-h-[48px]"
        >
          {lang === 'hi' ? 'जाँच शुरू करें' : 'Start Check'}
        </button>
      </div>
    );
  }

  const theme =
    result.level === 'RED'
      ? {
          bg: 'bg-[#FEF2F2]',
          border: 'border-[#B91C1C]',
          badgeBg: 'bg-[#B91C1C] text-white',
          icon: AlertOctagon,
        }
      : result.level === 'AMBER'
        ? {
            bg: 'bg-[#FFFBEB]',
            border: 'border-[#D99B00]',
            badgeBg: 'bg-[#F2B705] text-[#23170F]',
            icon: AlertTriangle,
          }
        : {
            bg: 'bg-[#ECFDF5]',
            border: 'border-[#2B7A4B]',
            badgeBg: 'bg-[#2B7A4B] text-white',
            icon: CheckCircle2,
          };

  const LevelIcon = theme.icon;

  const whatsappSummary = encodeURIComponent(
    lang === 'hi'
      ? `साथी मार्गदर्शन (${result.labelHi}):\nकारण: ${result.reasonHi}\nकहाँ जाएँ: ${result.workerHi}\nकदम: ${result.actionHi}\n(यह कोई मेडिकल निदान नहीं है)`
      : `Saathi Care Guide (${result.labelEn}):\nReason: ${result.reasonEn}\nGo to: ${result.workerEn}\nNext step: ${result.actionEn}\n(This is not a diagnosis)`,
  );

  const handleSaveSummary = () => {
    const text = [
      'Saathi: Not a doctor. A guide to the right door.',
      `Level: ${result.level} (${lang === 'hi' ? result.labelHi : result.labelEn})`,
      `Reason: ${lang === 'hi' ? result.reasonHi : result.reasonEn}`,
      `Recommended Door / Worker: ${lang === 'hi' ? result.workerHi : result.workerEn}`,
      `Action: ${lang === 'hi' ? result.actionHi : result.actionEn}`,
      `Disclaimer: ${lang === 'hi' ? result.disclaimerHi : result.disclaimerEn}`,
      'Note: No personal information is stored in this summary.',
    ].join('\n');

    const blob = new Blob([text], {type: 'text/plain;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `saathi-care-guide-${result.level.toLowerCase()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    setSavedToast(true);
  };

  const handleAlertAsha = () => {
    const id = onAlertAsha();
    setAlertSentId(id);
  };

  const spokenSummary =
    aiExplanation ||
    (lang === 'hi'
      ? `${result.labelHi}. ${result.reasonHi} ${result.actionHi}`
      : `${result.labelEn}. ${result.reasonEn} ${result.actionEn}`);

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {/* Traffic-Light Outcome Card */}
      <section
        className={`rounded-3xl border-2 ${theme.border} ${theme.bg} p-5 sm:p-7 space-y-5 shadow-sm`}
      >
        {/* Traffic light row + Read Aloud */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2 text-base sm:text-lg font-extrabold ${theme.badgeBg}`}
            >
              <LevelIcon className="w-6 h-6" />
              {lang === 'hi' ? result.labelHi : result.labelEn}
            </span>
          </div>

          <button
            type="button"
            onClick={() => speakText(spokenSummary, lang)}
            className="inline-flex items-center gap-2 rounded-xl border border-[#784822]/25 bg-white px-4 py-2.5 text-sm font-bold text-[#23170F] hover:bg-[#F3EAD8] min-h-[44px]"
          >
            <Volume2 className="w-4 h-4 text-[#C4512C]" />
            {lang === 'hi' ? 'आवाज़ में सुनें' : 'Read Result Aloud'}
          </button>
        </div>

        {/* One-line reason (no disease names) */}
        <div className="space-y-2">
          <p className="text-lg sm:text-xl font-extrabold text-[#23170F] leading-snug">
            {lang === 'hi' ? result.reasonHi : result.reasonEn}
          </p>
          <p className="text-base font-semibold text-[#3F2E21]">
            {lang === 'hi' ? result.actionHi : result.actionEn}
          </p>
        </div>

        {/* Right Health Worker */}
        <div className="rounded-2xl border border-[#784822]/20 bg-white p-4 flex items-center gap-3">
          <Stethoscope className="w-6 h-6 text-[#C4512C] shrink-0" />
          <div>
            <p className="text-xs font-bold text-[#5C4738]">
              {lang === 'hi' ? 'सही स्वास्थ्य दरवाज़ा / कर्मी' : 'Right Health Door / Worker'}
            </p>
            <p className="text-base font-extrabold text-[#23170F]">
              {lang === 'hi' ? result.workerHi : result.workerEn}
            </p>
          </div>
        </div>

        {result.escalatedDueToUncertainty && (
          <div className="rounded-2xl border border-[#D99B00]/50 bg-[#FFF8DC] p-3.5 text-sm font-semibold text-[#5C3D00]">
            {lang === 'hi'
              ? 'आपने कम से कम एक सवाल पर "पता नहीं" चुना, इसलिए सुरक्षा के लिए यह मामला ऊपर बढ़ाया गया है और आशा दीदी की समीक्षा सूची में जोड़ा गया है।'
              : 'Escalated upward for safety because "Don\'t know" was selected, and flagged for ASHA review.'}
          </div>
        )}

        {/* Warm Explanation (Gemini + safety filter) */}
        <div className="rounded-2xl border border-[#784822]/15 bg-white/90 p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-[#5C4738]">
              {lang === 'hi' ? 'सरल भाषा में मार्गदर्शन' : 'Simple Guidance'}
            </p>
            <AiBadge
              lang={lang}
              isLoading={loadingExplain}
              isAiGenerated={isAiGenerated}
              usedFallback={usedFallback}
            />
          </div>
          <p className="text-base text-[#23170F] leading-relaxed">
            {aiExplanation}
          </p>
        </div>

        {/* Mandatory "Not a diagnosis" disclaimer */}
        <div
          role="note"
          className="flex items-start gap-2.5 rounded-2xl border border-[#23170F]/20 bg-white px-4 py-3 text-sm font-bold text-[#23170F]"
        >
          <ShieldAlert className="w-5 h-5 text-[#C4512C] shrink-0 mt-0.5" />
          <span>{lang === 'hi' ? result.disclaimerHi : result.disclaimerEn}</span>
        </div>
      </section>

      {/* Action Buttons: Call 108, Call ASHA, Call PHC, Share WhatsApp, Alert ASHA, Save */}
      <section className="rounded-3xl border border-[#784822]/20 bg-white p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-extrabold text-[#23170F]">
          {lang === 'hi' ? 'अगला कदम चुनें (Connect)' : 'Connect Now'}
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <a
            href={`tel:${SAMPLE_NUMBERS.emergency108}`}
            className="flex items-center justify-center gap-2 rounded-2xl bg-[#B91C1C] hover:bg-[#991B1B] text-white font-bold py-3.5 px-4 min-h-[52px]"
          >
            <PhoneCall className="w-5 h-5" />
            {lang === 'hi' ? '108 कॉल करें' : 'Call 108'}
          </a>
          <a
            href={`tel:${SAMPLE_NUMBERS.ashaPhone.replace(/\s+/g, '')}`}
            className="flex items-center justify-center gap-2 rounded-2xl bg-[#2B7A4B] hover:bg-[#1E5B37] text-white font-bold py-3.5 px-4 min-h-[52px]"
          >
            <PhoneCall className="w-5 h-5" />
            {lang === 'hi' ? 'आशा दीदी को कॉल' : 'Call ASHA'}
          </a>
          <a
            href={`tel:${SAMPLE_NUMBERS.phcPhone.replace(/\s+/g, '')}`}
            className="flex items-center justify-center gap-2 rounded-2xl bg-[#C4512C] hover:bg-[#A83E1D] text-white font-bold py-3.5 px-4 min-h-[52px]"
          >
            <PhoneCall className="w-5 h-5" />
            {lang === 'hi' ? 'PHC को कॉल करें' : 'Call PHC'}
          </a>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <a
            href={`https://wa.me/?text=${whatsappSummary}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 rounded-2xl border border-[#2B7A4B]/35 bg-[#EDF7F1] hover:bg-[#D1FAE5] text-[#1E5B37] font-bold py-3 px-4 min-h-[48px]"
          >
            <MessageCircle className="w-5 h-5" />
            {lang === 'hi' ? 'WhatsApp पर भेजें' : 'Share by WhatsApp'}
          </a>

          <button
            type="button"
            onClick={handleAlertAsha}
            disabled={!!alertSentId}
            className="flex items-center justify-center gap-2 rounded-2xl border border-[#D99B00]/50 bg-[#FFF8DC] hover:bg-[#F2B705] disabled:opacity-75 text-[#23170F] font-bold py-3 px-4 min-h-[48px]"
          >
            <BellRing className="w-5 h-5 text-[#B45309]" />
            {alertSentId
              ? lang === 'hi'
                ? 'अलर्ट भेजा गया'
                : 'ASHA Alerted'
              : lang === 'hi'
                ? 'आशा को अलर्ट भेजें'
                : 'Alert ASHA'}
          </button>

          <button
            type="button"
            onClick={handleSaveSummary}
            className="flex items-center justify-center gap-2 rounded-2xl border border-[#784822]/25 bg-[#FBF7EE] hover:bg-[#F3EAD8] text-[#23170F] font-bold py-3 px-4 min-h-[48px]"
          >
            <Download className="w-5 h-5 text-[#5C4738]" />
            {lang === 'hi' ? 'सारांश सेव करें' : 'Save summary'}
          </button>
        </div>

        {alertSentId && (
          <div className="rounded-2xl border border-[#2B7A4B]/30 bg-[#ECFDF5] p-3.5 flex flex-wrap items-center justify-between gap-3 text-sm text-[#1E5B37]">
            <span className="font-semibold">
              {lang === 'hi'
                ? `बिना व्यक्तिगत जानकारी के अलर्ट (${alertSentId}) आशा कार्यकर्ता सूची में जुड़ गया है।`
                : `Anonymous alert (${alertSentId}) added to Health Worker Mode.`}
            </span>
            <button
              type="button"
              onClick={onOpenWorkerMode}
              className="font-extrabold underline"
            >
              {lang === 'hi' ? 'आशा मोड में देखें' : 'Open Worker Mode'}
            </button>
          </div>
        )}

        {savedToast && (
          <p className="text-xs font-semibold text-[#2B7A4B]">
            {lang === 'hi'
              ? 'गैर-निदान सारांश फ़ाइल डाउनलोड हो गई।'
              : 'Non-diagnostic care summary downloaded.'}
          </p>
        )}

        <div className="pt-2">
          <button
            type="button"
            onClick={onStartNewCheck}
            className="inline-flex items-center gap-2 text-sm font-bold text-[#A83E1D] hover:underline min-h-[44px]"
          >
            <RotateCcw className="w-4 h-4" />
            {lang === 'hi' ? 'किसी और के लिए नई जाँच करें' : 'Start another check'}
          </button>
        </div>
      </section>
    </div>
  );
}
