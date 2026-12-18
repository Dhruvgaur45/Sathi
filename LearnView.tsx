import {useState} from 'react';
import {Sparkles, Volume2} from 'lucide-react';
import {LEARN_CARDS} from '../data/sampleData';
import {speakText} from '../lib/speech';
import type {Language} from '../lib/types';
import {
  getCareNavigationGuidance,
  type SafeAiTextResult,
} from '../services/geminiService';
import {AiBadge} from './AiBadge';

interface LearnViewProps {
  lang: Language;
}

export function LearnView({lang}: LearnViewProps) {
  const [cardAiMap, setCardAiMap] = useState<Record<string, SafeAiTextResult>>(
    {},
  );
  const [loadingCardId, setLoadingCardId] = useState<string | null>(null);

  const handleListen = (title: string, points: string[]) => {
    const script = `${title}. ${points.join('. ')}`;
    speakText(script, lang);
  };

  const handleExplainSimply = async (
    cardId: string,
    title: string,
    points: string[],
  ) => {
    setLoadingCardId(cardId);
    const fallbackText =
      lang === 'hi'
        ? `${title}: ${points.slice(0, 2).join('। ')}। यदि खतरे के संकेत दिखें तो तुरंत 108 पर कॉल करें।`
        : `${title}: ${points.slice(0, 2).join('. ')}. Call 108 right away if danger signs appear.`;

    const res = await getCareNavigationGuidance({
      topic: title,
      context: `Guidance points: ${points.join('; ')}`,
      language: lang,
      fallbackText,
    });
    setCardAiMap((prev) => ({...prev, [cardId]: res}));
    setLoadingCardId(null);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#23170F]">
          {lang === 'hi'
            ? 'कब स्वास्थ्य केंद्र जाएँ (सरल सीख)'
            : 'When to Go to a Health Centre'}
        </h1>
        <p className="text-sm text-[#5C4738]">
          {lang === 'hi'
            ? 'खतरे के संकेत पहचानें और जानें कि आशा, ANM, उप-केंद्र, PHC, CHC व 108 कैसे मदद करते हैं। इसमें कोई दवा या नुस्खा नहीं है।'
            : 'Spot warning signs early and learn the roles of ASHA, ANM, Sub-Centre, PHC, CHC, and 108. No medicines or remedies.'}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {LEARN_CARDS.map((card) => {
          const title = lang === 'hi' ? card.titleHi : card.titleEn;
          const points = lang === 'hi' ? card.pointsHi : card.pointsEn;
          const aiState = cardAiMap[card.id];
          const isLoading = loadingCardId === card.id;

          return (
            <article
              key={card.id}
              className="rounded-3xl border border-[#784822]/20 bg-white p-5 sm:p-6 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="text-lg font-extrabold text-[#23170F] leading-snug">
                    {title}
                  </h2>
                  {card.urgentLevel && (
                    <span
                      className={`rounded-lg px-2.5 py-1 text-xs font-extrabold shrink-0 ${
                        card.urgentLevel === 'RED'
                          ? 'bg-[#B91C1C] text-white'
                          : 'bg-[#F2B705] text-[#23170F]'
                      }`}
                    >
                      {card.urgentLevel}
                    </span>
                  )}
                </div>

                <ul className="space-y-2 text-sm text-[#3F2E21] list-disc pl-5">
                  {points.map((pt) => (
                    <li key={pt} className="leading-relaxed">
                      {pt}
                    </li>
                  ))}
                </ul>

                {(isLoading || aiState) && (
                  <div className="rounded-2xl border border-[#784822]/15 bg-[#FBF7EE] p-3.5 space-y-1.5">
                    <AiBadge
                      lang={lang}
                      isLoading={isLoading}
                      isAiGenerated={aiState?.isAiGenerated}
                      usedFallback={aiState?.usedFallback}
                    />
                    {aiState && (
                      <p className="text-sm text-[#23170F] leading-relaxed">
                        {aiState.text}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleListen(title, points)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#C4512C]/30 bg-[#FFF5EB] hover:bg-[#C4512C] hover:text-white text-[#A83E1D] font-bold py-2.5 px-4 text-sm min-h-[44px] transition-colors"
                >
                  <Volume2 className="w-4 h-4" />
                  {lang === 'hi' ? 'हिन्दी में सुनें' : 'Read Aloud'}
                </button>

                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => handleExplainSimply(card.id, title, points)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#784822]/25 bg-white hover:bg-[#F3EAD8] text-[#23170F] font-bold py-2.5 px-4 text-sm min-h-[44px] transition-colors disabled:opacity-60"
                >
                  <Sparkles className="w-4 h-4 text-[#C4512C]" />
                  {lang === 'hi' ? 'सरल भाषा में (AI)' : 'Explain Simply (AI)'}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
