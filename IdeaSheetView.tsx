import {useState} from 'react';
import {Printer, Sparkles} from 'lucide-react';
import type {Language} from '../lib/types';
import {
  getCareNavigationGuidance,
  type SafeAiTextResult,
} from '../services/geminiService';
import {AiBadge} from './AiBadge';
import {MadhubaniBorder} from './MadhubaniBorder';

interface IdeaSheetViewProps {
  lang: Language;
}

export function IdeaSheetView({lang}: IdeaSheetViewProps) {
  const [aiPitch, setAiPitch] = useState<SafeAiTextResult | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const handleExplainPilot = async () => {
    setAiLoading(true);
    const fallbackText =
      lang === 'hi'
        ? 'साथी 2-गाँव पायलट में 200 मामलों को आशा और डॉक्टरों की समीक्षा के साथ परखेगा—लक्ष्य है समय पर देखभाल, बिना निदान और सुरक्षित रेफरल।'
        : 'Saathi tests a 2-village pilot across 200 cases reviewed by ASHA workers and doctors, tracking timely care, safe upward escalation, and trust without diagnosis.';

    const res = await getCareNavigationGuidance({
      topic: 'Explain the Saathi Idea Sheet and 2-village pilot simply',
      context:
        '3 steps: Listen, Match (triage-rules.json), Connect. Pilot: 2 villages, 200 cases reviewed by ASHA and doctors measuring accuracy, time to care, trust. Risk: under-triage prevented by RED straight to 108 and upward escalation on Dont know.',
      language: lang,
      fallbackText,
    });
    setAiPitch(res);
    setAiLoading(false);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5 print-only-full">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#23170F]">
            {lang === 'hi' ? 'साथी · 1-पेज आइडिया शीट' : 'Saathi · One-Page Idea Sheet'}
          </h1>
          <p className="text-sm text-[#5C4738]">
            {lang === 'hi'
              ? 'प्रिंट या PDF के रूप में सहेजने के लिए तैयार सारांश'
              : 'Printable one-page overview for clinical reviewers and village pilots'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={aiLoading}
            onClick={handleExplainPilot}
            className="inline-flex items-center gap-2 rounded-2xl border border-[#784822]/25 bg-white hover:bg-[#F3EAD8] text-[#23170F] font-bold px-4 py-3 text-sm min-h-[46px] disabled:opacity-60"
          >
            <Sparkles className="w-4 h-4 text-[#C4512C]" />
            {lang === 'hi' ? 'सरल सारांश (AI)' : 'Simple Pitch (AI)'}
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-2xl bg-[#C4512C] hover:bg-[#A83E1D] text-white font-bold px-5 py-3 text-sm min-h-[46px]"
          >
            <Printer className="w-4 h-4" />
            {lang === 'hi' ? 'प्रिंट / PDF सेव करें' : 'Print / Save as PDF'}
          </button>
        </div>
      </div>

      {(aiLoading || aiPitch) && (
        <div className="no-print rounded-2xl border border-[#784822]/20 bg-white p-4 space-y-1.5">
          <AiBadge
            lang={lang}
            isLoading={aiLoading}
            isAiGenerated={aiPitch?.isAiGenerated}
            usedFallback={aiPitch?.usedFallback}
          />
          {aiPitch && (
            <p className="text-sm text-[#23170F] leading-relaxed">
              {aiPitch.text}
            </p>
          )}
        </div>
      )}

      <article className="rounded-3xl border border-[#784822]/25 bg-white overflow-hidden shadow-sm">
        <MadhubaniBorder />

        <div className="p-6 sm:p-8 space-y-6">
          <header className="border-b border-[#784822]/15 pb-4">
            <h2 className="text-2xl font-extrabold text-[#23170F]">
              {lang === 'hi'
                ? 'साथी: डॉक्टर नहीं, सही दरवाज़े का मार्गदर्शक।'
                : 'Saathi: Not a doctor. A guide to the right door.'}
            </h2>
            <p className="mt-1 text-sm text-[#5C4738]">
              {lang === 'hi'
                ? 'ग्रामीण भारतीय परिवारों के लिए बिना निदान, बिना दवा सलाह वाला सुरक्षित स्वास्थ्य मार्गदर्शन ऐप (PWA)।'
                : 'Offline-ready care-navigation PWA for rural Indian families—zero diagnosis, zero medicines, deterministic triage rules.'}
            </p>
          </header>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <section className="space-y-2">
              <h3 className="text-base font-extrabold text-[#C4512C]">
                {lang === 'hi' ? '1. यह क्या करता है (What it does)' : '1. What It Does'}
              </h3>
              <p className="text-sm text-[#3F2E21] leading-relaxed">
                {lang === 'hi'
                  ? 'यह परिवारों को सरल सवालों और आवाज़ के ज़रिए यह तय करने में मदद करता है कि कब तुरंत 108 पर कॉल करना है (लाल), कब आज उप-केंद्र या PHC जाना है (पीला), और कब ग्राम स्वास्थ्य दिवस पर आशा/ANM से मिलना है (हरा)। यह कभी बीमारी का नाम या दवा नहीं बताता।'
                  : 'Helps families decide when and where to seek care—RED (call 108 now), AMBER (visit Sub-Centre/PHC today), or GREEN (meet ASHA/ANM this week). Never diagnoses, names diseases, or suggests medicines.'}
              </p>
            </section>

            <section className="space-y-2">
              <h3 className="text-base font-extrabold text-[#2B7A4B]">
                {lang === 'hi' ? '2. तीन चरण (The 3 Steps)' : '2. The 3 Steps'}
              </h3>
              <ul className="text-sm text-[#3F2E21] space-y-1.5 list-disc pl-5">
                <li>
                  <strong>Listen:</strong>{' '}
                  {lang === 'hi'
                    ? 'आवाज़ (hi-IN) या लक्षण चित्रों से परेशानी सुनना + 5–7 सरल हाँ/नहीं सवाल।'
                    : 'Family speaks or taps symptom icons + answers 5–7 read-aloud yes/no questions.'}
                </li>
                <li>
                  <strong>Match:</strong>{' '}
                  {lang === 'hi'
                    ? 'हार्ड-कोडेड नियम-तालिका (triage-rules.json) स्तर तय करती है; Gemini केवल भाषा सरल बनाता है।'
                    : 'Hard-coded triage-rules.json decides RED/AMBER/GREEN; Gemini only extracts danger signs and explains kindly.'}
                </li>
                <li>
                  <strong>Connect:</strong>{' '}
                  {lang === 'hi'
                    ? '108, आशा दीदी, PHC कॉल, WhatsApp शेयर और आशा अलर्ट।'
                    : 'One-tap Call 108 / ASHA / PHC, WhatsApp share, and anonymous ASHA alert.'}
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h3 className="text-base font-extrabold text-[#23170F]">
                {lang === 'hi' ? '3. हम इसे कैसे परखेंगे (How We Test It)' : '3. How We Test It'}
              </h3>
              <p className="text-sm text-[#3F2E21] leading-relaxed">
                {lang === 'hi'
                  ? '2 गाँवों का पायलट: आशा कार्यकर्ताओं और डॉक्टरों द्वारा 200 मामलों की समीक्षा। हम मुख्य रूप से तीन चीज़ें मापेंगे: (1) सुरक्षा और सटीकता (Accuracy), (2) सही केंद्र तक पहुँचने का समय (Time to Care), और (3) परिवारों व आशा का विश्वास (Trust)।'
                  : '2-village pilot with 200 cases independently reviewed by ASHA workers and doctors, measuring triage safety accuracy, time to care, and family/ASHA trust.'}
              </p>
            </section>

            <section className="space-y-2">
              <h3 className="text-base font-extrabold text-[#B91C1C]">
                {lang === 'hi' ? '4. एक बड़ा जोखिम और बचाव (Risk & Prevention)' : '4. One Risk & How We Prevent It'}
              </h3>
              <p className="text-sm text-[#3F2E21] leading-relaxed">
                <strong>{lang === 'hi' ? 'जोखिम (Under-triage):' : 'Risk (Under-triage):'}</strong>{' '}
                {lang === 'hi'
                  ? 'किसी गंभीर खतरे के संकेत का कम आंका जाना।'
                  : 'Missing a serious danger sign and advising a family to wait.'}
              </p>
              <ul className="text-sm text-[#3F2E21] space-y-1 list-disc pl-5">
                <li>
                  {lang === 'hi'
                    ? 'कोई भी खतरे का संकेत सीधे RED (108 आपातकाल) पर जाता है।'
                    : 'Any danger sign routes straight to RED emergency (Call 108).'}
                </li>
                <li>
                  {lang === 'hi'
                    ? '"पता नहीं" जवाब देने पर स्तर स्वतः ऊपर बढ़ता है (Upward escalation)।'
                    : 'Any "Don\'t know" answer escalates upward automatically.'}
                </li>
                <li>
                  {lang === 'hi'
                    ? 'सभी संदिग्ध और फ्लैग मामले आशा कार्यकर्ता मोड में समीक्षा के लिए दिखते हैं।'
                    : 'ASHA reviews all uncertainty-flagged cases in Health Worker Mode.'}
                </li>
              </ul>
            </section>
          </div>
        </div>

        <MadhubaniBorder />
      </article>
    </div>
  );
}
