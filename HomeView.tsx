import {useEffect, useRef, useState} from 'react';
import {
  Ambulance,
  ArrowRight,
  BookOpen,
  Building2,
  ClipboardCheck,
  HelpCircle,
  Home as HomeIcon,
  Hospital,
  Languages,
  MapPin,
  Mic,
  MicOff,
  PhoneCall,
  Send,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Type as TypeIcon,
  UserCheck,
  Volume2,
} from 'lucide-react';
import {SAMPLE_NUMBERS} from '../data/sampleData';
import {mapSignsToSymptomIcons} from '../lib/greeterValidator';
import {createSpeechRecognition, speakText, stopSpeaking} from '../lib/speech';
import type {CheckPrefill, Language, PatientGroup, TabId} from '../lib/types';
import {
  askNavigationHelpWithSaathi,
  greetFamilyWithSaathi,
  type NavigationHelpResult,
  type VoiceGreeterResult,
} from '../services/geminiService';
import {AiBadge} from './AiBadge';
import {MadhubaniBorder} from './MadhubaniBorder';
import {PWAInstallButton} from './PWAControls';

interface HomeViewProps {
  lang: Language;
  onToggleLang: () => void;
  largeText: boolean;
  onToggleLargeText: () => void;
  onStartCheck: (preferMic?: boolean, prefill?: CheckPrefill | null) => void;
  onNavigate: (tab: TabId) => void;
  hasLastResult: boolean;
}

const PATIENT_LABELS: Record<PatientGroup, {hi: string; en: string}> = {
  child_under_5: {hi: '5 साल से छोटा बच्चा', en: 'Child under 5'},
  adult: {hi: 'वयस्क', en: 'Adult'},
  elder: {hi: 'बुज़ुर्ग', en: 'Elder'},
  pregnant: {hi: 'गर्भवती महिला', en: 'Pregnant woman'},
};

export function HomeView({
  lang,
  onToggleLang,
  largeText,
  onToggleLargeText,
  onStartCheck,
  onNavigate,
  hasLastResult,
}: HomeViewProps) {
  const [imgFailed, setImgFailed] = useState(false);

  // Voice Greeter state
  const [voiceInput, setVoiceInput] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [micNotice, setMicNotice] = useState<string | null>(null);
  const [greeterLoading, setGreeterLoading] = useState(false);
  const [greeterResult, setGreeterResult] = useState<VoiceGreeterResult | null>(
    null,
  );

  // "Kya poochhna hai?" help state
  const [helpOpen, setHelpOpen] = useState(false);
  const [questionText, setQuestionText] = useState('');
  const [aiHelp, setAiHelp] = useState<NavigationHelpResult | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const recognitionRef = useRef<ReturnType<typeof createSpeechRecognition>>(null);
  const autoStartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const helpInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (autoStartTimerRef.current) {
        clearTimeout(autoStartTimerRef.current);
      }
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore cleanup errors
      }
      stopSpeaking();
    };
  }, []);

  const buildPrefill = (res: VoiceGreeterResult, rawText: string): CheckPrefill => ({
    patientGroup: res.patient_type,
    spokenText: rawText.trim(),
    extractedSigns: res.mentioned_signs,
    selectedIcons: mapSignsToSymptomIcons(res.mentioned_signs),
    replyText: res.reply_text,
    detectedLanguage: res.language,
  });

  const cancelAutoAdvance = () => {
    if (autoStartTimerRef.current) {
      clearTimeout(autoStartTimerRef.current);
      autoStartTimerRef.current = null;
    }
  };

  const runVoiceGreeter = async (spokenOrTypedText: string) => {
    const clean = spokenOrTypedText.trim();
    if (!clean) return;

    cancelAutoAdvance();
    setGreeterLoading(true);
    setMicNotice(null);

    const res = await greetFamilyWithSaathi({
      text: clean,
      uiLanguage: lang,
    });

    setGreeterResult(res);
    setGreeterLoading(false);

    const speakLang: Language = res.language === 'en' ? 'en' : 'hi';
    speakText(res.reply_text, speakLang);

    const prefill = buildPrefill(res, clean);
    autoStartTimerRef.current = setTimeout(() => {
      onStartCheck(false, prefill);
    }, 1600);
  };

  const handleMicButtonTap = () => {
    cancelAutoAdvance();
    setMicNotice(null);

    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore
      }
      setIsListening(false);
      return;
    }

    const rec = createSpeechRecognition();
    if (!rec) {
      setMicNotice(
        lang === 'hi'
          ? 'इस ब्राउज़र में माइक उपलब्ध नहीं है — नीचे हिंदी, हिंग्लिश या अंग्रेज़ी में लिखें और "सुनें और आगे बढ़ें" दबाएँ।'
          : 'Microphone unavailable in this browser — type in Hindi, Hinglish, or English below and tap Start.',
      );
      return;
    }

    recognitionRef.current = rec;
    rec.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.continuous = false;

    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript ?? '';
      setIsListening(false);
      if (transcript.trim()) {
        setVoiceInput(transcript);
        void runVoiceGreeter(transcript);
      }
    };

    rec.onerror = (event) => {
      setIsListening(false);
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setMicNotice(
          lang === 'hi'
            ? 'माइक की अनुमति नहीं मिली — कोई बात नहीं, नीचे लिखकर या सीधे जाँच शुरू करें।'
            : 'Microphone permission denied — you can type below or start manual check.',
        );
      } else {
        setMicNotice(
          lang === 'hi'
            ? 'आवाज़ साफ़ नहीं मिली — नीचे लिखकर भेजें या फिर से माइक दबाएँ।'
            : 'Could not hear clearly — type below or tap the mic again.',
        );
      }
    };

    rec.onend = () => {
      setIsListening(false);
    };

    try {
      setIsListening(true);
      rec.start();
    } catch {
      setIsListening(false);
      setMicNotice(
        lang === 'hi'
          ? 'माइक शुरू नहीं हो सका — कृपया नीचे लिखें।'
          : 'Could not start microphone — please type below.',
      );
    }
  };

  const handleGreeterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runVoiceGreeter(voiceInput);
  };

  const handleOpenHelp = () => {
    setHelpOpen(true);
    setTimeout(() => {
      helpInputRef.current?.focus();
    }, 60);
  };

  const submitHelpQuestion = async (rawQuestion: string) => {
    const clean = rawQuestion.trim();
    if (!clean) return;
    setHelpOpen(true);
    setQuestionText(clean);
    setAiLoading(true);
    const res = await askNavigationHelpWithSaathi({
      question: clean,
      language: lang,
    });
    setAiHelp(res);
    setAiLoading(false);
  };

  const handleHelpFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitHelpQuestion(questionText);
  };

  const stops = [
    {
      id: 'house',
      icon: HomeIcon,
      titleHi: 'घर',
      titleEn: 'Home',
      subHi: 'परिवार की बात',
      subEn: 'Family shares',
      action: () => onStartCheck(false, null),
    },
    {
      id: 'asha',
      icon: UserCheck,
      titleHi: 'आशा दीदी',
      titleEn: 'ASHA Didi',
      subHi: 'गाँव में मदद',
      subEn: 'Village guide',
      action: () => onNavigate('find_care'),
    },
    {
      id: 'subcentre',
      icon: Stethoscope,
      titleHi: 'उप-केंद्र',
      titleEn: 'Sub-Centre',
      subHi: 'ANM जाँच',
      subEn: 'ANM check',
      action: () => onNavigate('find_care'),
    },
    {
      id: 'phc',
      icon: Hospital,
      titleHi: 'PHC केंद्र',
      titleEn: 'PHC Clinic',
      subHi: 'डॉक्टर से मिलें',
      subEn: 'See doctor',
      action: () => onNavigate('find_care'),
    },
    {
      id: '108',
      icon: Ambulance,
      titleHi: '108 एम्बुलेंस',
      titleEn: '108 Ambulance',
      subHi: 'तुरंत अस्पताल',
      subEn: 'Urgent hospital',
      action: () => onNavigate('find_care'),
    },
  ];

  const steps = [
    {
      num: '1',
      titleHi: 'सुनें (Listen)',
      titleEn: 'Listen',
      descHi: 'बोलकर या चित्र दबाकर बताएँ कि किसे क्या परेशानी है।',
      descEn: 'Speak or tap symptom icons to share who is unwell.',
      color: 'bg-[#F2B705]/25 text-[#23170F] border-[#D99B00]/40',
    },
    {
      num: '2',
      titleHi: 'मिलाएँ (Match)',
      titleEn: 'Match',
      descHi: 'सुरक्षित नियम-तालिका तुरंत तय करती है कि कितनी जल्दी जाना है।',
      descEn: 'Fixed safety rules decide whether to go now, today, or this week.',
      color: 'bg-[#C4512C]/15 text-[#23170F] border-[#C4512C]/35',
    },
    {
      num: '3',
      titleHi: 'जोड़ें (Connect)',
      titleEn: 'Connect',
      descHi: 'सीधे 108, आशा दीदी या नज़दीकी PHC से जुड़ें।',
      descEn: 'Call 108, ASHA Didi, or the nearest PHC in one tap.',
      color: 'bg-[#2B7A4B]/15 text-[#23170F] border-[#2B7A4B]/35',
    },
  ];

  const quickNavChips = [
    {
      id: 'nearest',
      hi: 'सबसे नज़दीकी केंद्र कहाँ है?',
      en: 'Where is the nearest centre?',
    },
    {
      id: 'colours',
      hi: 'लाल, पीला, हरा रंग का क्या मतलब है?',
      en: 'What do the colours mean?',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Main Hero with Village Map & AI Voice Greeter */}
      <section className="rounded-3xl border border-[#784822]/20 bg-white overflow-hidden shadow-sm">
        <MadhubaniBorder />

        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Left Copy & AI Voice Greeter */}
          <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between gap-5">
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs sm:text-sm font-semibold text-[#A83E1D]">
                  {lang === 'hi'
                    ? 'ग्रामीण परिवार स्वास्थ्य मार्गदर्शक'
                    : 'Rural Family Care Navigation'}
                </span>

                <div className="flex md:hidden items-center gap-2">
                  <button
                    type="button"
                    onClick={onToggleLang}
                    aria-label={lang === 'hi' ? 'Switch to English' : 'हिन्दी में बदलें'}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#784822]/25 bg-[#FBF7EE] px-3 py-2 text-xs sm:text-sm font-bold text-[#23170F] hover:bg-[#F3EAD8] transition-colors min-h-[44px] whitespace-nowrap shrink-0"
                  >
                    <Languages className="w-4 h-4 text-[#C4512C]" />
                    {lang === 'hi' ? 'English' : 'हिन्दी'}
                  </button>
                  <button
                    type="button"
                    onClick={onToggleLargeText}
                    aria-pressed={largeText}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs sm:text-sm font-bold transition-colors min-h-[44px] whitespace-nowrap shrink-0 ${
                      largeText
                        ? 'border-[#C4512C] bg-[#C4512C] text-white'
                        : 'border-[#784822]/25 bg-[#FBF7EE] text-[#23170F] hover:bg-[#F3EAD8]'
                    }`}
                  >
                    <TypeIcon className="w-4 h-4" />
                    {lang === 'hi' ? 'बड़ा अक्षर' : 'Large Text'}
                  </button>
                </div>
              </div>

              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-[#23170F] leading-snug text-balance">
                {lang === 'hi'
                  ? 'साथी: डॉक्टर नहीं, सही दरवाज़े का मार्गदर्शक।'
                  : 'Saathi: Not a doctor. A guide to the right door.'}
              </h1>

              <p className="text-base text-[#5C4738] leading-relaxed">
                {lang === 'hi'
                  ? 'हिंदी, हिंग्लिश या अंग्रेज़ी में बोलें या लिखें — साथी समझकर सीधे आपकी जाँच शुरू कर देगा।'
                  : 'Speak or type in Hindi, Hinglish, or English — Saathi welcomes you and pre-fills your check.'}
              </p>
            </div>

            {/* AI Voice Greeter */}
            <div className="space-y-3">
              <button
                type="button"
                onClick={handleMicButtonTap}
                className={`w-full flex items-center justify-center gap-3 rounded-2xl px-6 py-4 text-lg font-bold shadow-md transition-all min-h-[60px] ${
                  isListening
                    ? 'bg-[#B91C1C] hover:bg-[#991B1B] text-white'
                    : 'bg-[#C4512C] hover:bg-[#A83E1D] active:scale-[0.99] text-white'
                }`}
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#F2B705] text-[#23170F] shrink-0">
                  {isListening ? (
                    <MicOff className="w-6 h-6" />
                  ) : (
                    <Mic className="w-6 h-6" />
                  )}
                </span>
                <span className="text-left leading-tight">
                  <span className="block">
                    {isListening
                      ? lang === 'hi'
                        ? 'सुन रहा हूँ... रोकने के लिए दबाएँ'
                        : 'Listening... tap to stop'
                      : lang === 'hi'
                        ? 'माइक दबाएँ और अपनी बात बोलें'
                        : 'Tap Mic & Speak in Any Language'}
                  </span>
                </span>
                <ArrowRight className="w-5 h-5 ml-auto shrink-0" />
              </button>

              {/* Voice transcript / type fallback bar */}
              <form
                onSubmit={handleGreeterSubmit}
                className="rounded-2xl border border-[#784822]/20 bg-[#FBF7EE] p-3 space-y-2.5"
              >
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    aria-label={
                      lang === 'hi'
                        ? 'बोलकर या लिखकर बताएँ (उदा. mere bete ko bahut tez bukhar hai)'
                        : 'Speak or type (e.g. mere bete ko bahut tez bukhar hai)'
                    }
                    value={voiceInput}
                    onChange={(e) => setVoiceInput(e.target.value)}
                    placeholder={
                      lang === 'hi'
                        ? 'उदा. "mere bete ko bahut tez bukhar hai"'
                        : 'e.g. "mere bete ko bahut tez bukhar hai"'
                    }
                    className="flex-1 rounded-xl border border-[#784822]/25 bg-white px-3.5 py-2.5 text-sm text-[#23170F] focus:outline-none focus:ring-2 focus:ring-[#C4512C]"
                  />
                  <button
                    type="submit"
                    disabled={greeterLoading || !voiceInput.trim()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#23170F] hover:bg-[#3F2E21] text-white font-bold px-4 py-2.5 text-sm min-h-[44px] disabled:opacity-45 whitespace-nowrap shrink-0"
                  >
                    <Send className="w-4 h-4 text-[#F2B705]" />
                    {greeterLoading
                      ? lang === 'hi'
                        ? 'समझ रहा है...'
                        : 'Listening...'
                      : lang === 'hi'
                        ? 'सुनें व जाँच शुरू करें'
                        : 'Start with this'}
                  </button>
                </div>

                {micNotice && (
                  <p role="status" className="text-xs font-medium text-[#7C2D12]">
                    {micNotice}
                  </p>
                )}

                {greeterLoading && <AiBadge lang={lang} isLoading />}

                {greeterResult && !greeterLoading && (
                  <div
                    role="status"
                    className="rounded-xl border border-[#2B7A4B]/30 bg-white p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <AiBadge
                        lang={lang}
                        isAiGenerated={greeterResult.isAiGenerated}
                        usedFallback={greeterResult.usedFallback}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          speakText(
                            greeterResult.reply_text,
                            greeterResult.language === 'en' ? 'en' : 'hi',
                          )
                        }
                        aria-label={lang === 'hi' ? 'आवाज़ सुनें' : 'Replay voice'}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#784822]/20 bg-[#FBF7EE] px-2.5 py-1 text-xs font-bold text-[#23170F]"
                      >
                        <Volume2 className="w-3.5 h-3.5 text-[#C4512C]" />
                        {lang === 'hi' ? 'सुनें' : 'Speak'}
                      </button>
                    </div>
                    <p className="text-sm sm:text-base font-bold text-[#23170F] leading-relaxed">
                      {greeterResult.reply_text}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-xs font-semibold text-[#1E5B37]">
                        {lang === 'hi' ? 'पहचाना गया:' : 'Detected:'}{' '}
                        {lang === 'hi'
                          ? PATIENT_LABELS[greeterResult.patient_type].hi
                          : PATIENT_LABELS[greeterResult.patient_type].en}
                        {greeterResult.mentioned_signs.length > 0 &&
                          ` (${greeterResult.mentioned_signs.length})`}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={cancelAutoAdvance}
                          className="rounded-lg border border-[#784822]/25 px-2.5 py-1.5 text-xs font-bold text-[#5C4738] hover:bg-[#F3EAD8]"
                        >
                          {lang === 'hi' ? 'रुकें' : 'Stay'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            cancelAutoAdvance();
                            onStartCheck(
                              false,
                              buildPrefill(greeterResult, voiceInput),
                            );
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#2B7A4B] hover:bg-[#1E5B37] text-white px-3 py-1.5 text-xs font-bold"
                        >
                          {lang === 'hi' ? 'जाँच में जाएँ' : 'Continue to Check'}
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </form>

              {/* Hero secondary actions + "Kya poochhna hai?" help button */}
              <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => onStartCheck(false, null)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#784822]/25 bg-[#FBF7EE] hover:bg-[#F3EAD8] px-3.5 py-2.5 text-sm font-bold text-[#23170F] min-h-[44px] whitespace-nowrap shrink-0"
                >
                  <Stethoscope className="w-4 h-4 text-[#C4512C]" />
                  {lang === 'hi' ? 'सीधे जाँच करें' : 'Manual Check'}
                </button>

                <button
                  type="button"
                  onClick={handleOpenHelp}
                  aria-expanded={helpOpen}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#D99B00]/50 bg-[#FFF8DC] hover:bg-[#F2B705]/30 px-3.5 py-2.5 text-sm font-extrabold text-[#23170F] min-h-[44px] whitespace-nowrap shrink-0"
                >
                  <HelpCircle className="w-4 h-4 text-[#A83E1D]" />
                  {lang === 'hi' ? 'क्या पूछना है?' : 'Kya poochhna hai?'}
                </button>

                <a
                  href={`tel:${SAMPLE_NUMBERS.emergency108}`}
                  className="hidden sm:inline-flex items-center justify-center gap-2 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white px-4 py-2.5 text-sm font-bold min-h-[44px] whitespace-nowrap shrink-0"
                >
                  <PhoneCall className="w-4 h-4" />
                  {lang === 'hi' ? 'आपातकाल: 108' : 'Emergency: Call 108'}
                </a>

                {hasLastResult && (
                  <button
                    type="button"
                    onClick={() => onNavigate('result')}
                    className="inline-flex items-center gap-2 rounded-xl border border-[#784822]/25 bg-[#FBF7EE] hover:bg-[#F3EAD8] px-4 py-2.5 text-sm font-semibold text-[#23170F] min-h-[44px] whitespace-nowrap shrink-0"
                  >
                    <ClipboardCheck className="w-4 h-4 text-[#2B7A4B]" />
                    {lang === 'hi' ? 'पिछला परिणाम' : 'Last Result'}
                  </button>
                )}
                <PWAInstallButton lang={lang} />
              </div>
            </div>
          </div>

          {/* Right Village Map Artwork */}
          <div className="lg:col-span-6 bg-[#F3EAD8] relative flex flex-col justify-between border-t lg:border-t-0 lg:border-l border-[#784822]/15">
            {!imgFailed ? (
              <img
                src="/src/assets/images/saathi_village_map_1797157309509.jpg"
                alt={
                  lang === 'hi'
                    ? 'गाँव का रास्ता: घर से आशा दीदी, उप-केंद्र, PHC और 108 एम्बुलेंस तक'
                    : 'Illustrated village path from home to ASHA Didi, Sub-Centre, PHC, and 108 Ambulance'
                }
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-56 sm:h-72 lg:h-full object-cover"
              />
            ) : (
              <div className="w-full h-64 lg:h-full flex flex-col items-center justify-center p-6 bg-gradient-to-br from-[#F2B705]/25 via-[#FBF7EE] to-[#2B7A4B]/20 text-center">
                <MapPin className="w-10 h-10 text-[#C4512C] mb-2" />
                <p className="font-bold text-[#23170F]">
                  {lang === 'hi'
                    ? 'घर → आशा दीदी → उप-केंद्र → PHC → 108'
                    : 'Home → ASHA Didi → Sub-Centre → PHC → 108'}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Interactive Winding Village Path Stops */}
        <div className="border-t border-[#784822]/15 bg-[#FBF7EE] px-4 py-4 sm:px-6">
          <p className="text-xs font-bold text-[#5C4738] mb-3">
            {lang === 'hi'
              ? 'गाँव का स्वास्थ्य मार्ग — किसी भी पड़ाव पर टैप करें:'
              : 'Village Care Path — tap any stop:'}
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {stops.map((stop, idx) => {
              const Icon = stop.icon;
              return (
                <button
                  key={stop.id}
                  type="button"
                  onClick={stop.action}
                  className="flex items-center gap-2.5 rounded-2xl border border-[#784822]/20 bg-white p-3 text-left hover:border-[#C4512C] hover:bg-[#FFF9EB] transition-colors min-h-[56px]"
                >
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-xl shrink-0 ${
                      idx === 4
                        ? 'bg-[#B91C1C] text-white'
                        : idx === 0
                          ? 'bg-[#F2B705] text-[#23170F]'
                          : 'bg-[#2B7A4B]/15 text-[#1E5B37]'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-[#23170F] truncate">
                      {lang === 'hi' ? stop.titleHi : stop.titleEn}
                    </span>
                    <span className="block text-xs text-[#5C4738] truncate">
                      {lang === 'hi' ? stop.subHi : stop.subEn}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <MadhubaniBorder />
      </section>

      {/* "Kya poochhna hai?" App Navigation Help Panel */}
      <section
        id="kya-poochhna-hai-panel"
        className={`rounded-3xl border bg-white p-5 sm:p-6 space-y-4 transition-colors ${
          helpOpen
            ? 'border-[#C4512C] shadow-sm'
            : 'border-[#784822]/20'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-[#23170F] flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-[#C4512C]" />
              {lang === 'hi'
                ? 'क्या पूछना है? (Kya poochhna hai?) — ऐप सहायता'
                : 'Kya poochhna hai? — App Navigation Help'}
            </h2>
            <p className="text-xs sm:text-sm text-[#5C4738]">
              {lang === 'hi'
                ? 'सिर्फ ऐप से जुड़े सवाल पूछें (जैसे नज़दीकी केंद्र, रंगों का मतलब, या आशा मोड)। बीमारी या दवा की सलाह नहीं दी जाती।'
                : 'Ask how to use Saathi (nearest centres, what RED/AMBER/GREEN mean). Medical or medicine questions are safely declined.'}
            </p>
          </div>
          {!helpOpen && (
            <button
              type="button"
              onClick={handleOpenHelp}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#FFF8DC] border border-[#D99B00]/50 px-3.5 py-2 text-xs font-extrabold text-[#23170F] min-h-[40px]"
            >
              {lang === 'hi' ? 'सवाल पूछें' : 'Ask Navigation Question'}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {quickNavChips.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => submitHelpQuestion(lang === 'hi' ? chip.hi : chip.en)}
              className="rounded-xl border border-[#784822]/20 bg-[#FBF7EE] hover:border-[#C4512C] hover:bg-[#FFF5EB] px-4 py-2.5 text-left text-xs sm:text-sm font-bold text-[#23170F] min-h-[44px]"
            >
              {lang === 'hi' ? chip.hi : chip.en}
            </button>
          ))}
        </div>

        <form onSubmit={handleHelpFormSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <input
            ref={helpInputRef}
            type="text"
            value={questionText}
            onChange={(e) => setQuestionText(e.target.value)}
            placeholder={
              lang === 'hi'
                ? 'उदा. लाल और पीले रंग का क्या मतलब है?'
                : 'e.g. Where is the nearest clinic, or what do the colours mean?'
            }
            className="flex-1 rounded-xl border border-[#784822]/25 bg-[#FBF7EE] px-4 py-3 text-sm text-[#23170F] focus:outline-none focus:ring-2 focus:ring-[#C4512C]"
          />
          <button
            type="submit"
            disabled={aiLoading || !questionText.trim()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#23170F] hover:bg-[#3F2E21] text-white font-bold px-5 py-3 text-sm min-h-[46px] disabled:opacity-50 whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4 text-[#F2B705]" />
            {lang === 'hi' ? 'पूछें' : 'Ask Help'}
          </button>
        </form>

        {(aiLoading || aiHelp) && (
          <div
            role="status"
            className={`rounded-2xl border p-4 space-y-2 ${
              aiHelp?.isMedicalRefusal
                ? 'border-[#B91C1C]/35 bg-[#FEF2F2]'
                : 'border-[#784822]/15 bg-[#FBF7EE]'
            }`}
          >
            <AiBadge
              lang={lang}
              isLoading={aiLoading}
              isAiGenerated={aiHelp?.isAiGenerated}
              usedFallback={aiHelp?.usedFallback}
            />
            {aiHelp && (
              <div className="flex items-start gap-2.5">
                {aiHelp.isMedicalRefusal && (
                  <ShieldAlert className="w-5 h-5 text-[#B91C1C] shrink-0 mt-0.5" />
                )}
                <p className="text-sm font-semibold text-[#23170F] leading-relaxed">
                  {aiHelp.text}
                </p>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Listen -> Match -> Connect Strip */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[#23170F]">
          {lang === 'hi' ? 'साथी कैसे मदद करता है' : 'How Saathi Helps in 3 Steps'}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {steps.map((st) => (
            <div
              key={st.num}
              className="rounded-2xl border border-[#784822]/15 bg-white p-5 flex items-start gap-4"
            >
              <span
                className={`flex h-10 w-10 items-center justify-center rounded-xl border text-base font-extrabold shrink-0 font-mono-tabular ${st.color}`}
              >
                {st.num}
              </span>
              <div>
                <h3 className="text-base font-bold text-[#23170F]">
                  {lang === 'hi' ? st.titleHi : st.titleEn}
                </h3>
                <p className="mt-1 text-sm text-[#5C4738] leading-relaxed">
                  {lang === 'hi' ? st.descHi : st.descEn}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Quick Doors to Other Tools */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => onNavigate('find_care')}
          className="rounded-2xl border border-[#784822]/20 bg-white p-4 text-left hover:border-[#2B7A4B] transition-colors min-h-[72px]"
        >
          <Building2 className="w-6 h-6 text-[#2B7A4B] mb-2" />
          <span className="block text-sm font-bold text-[#23170F]">
            {lang === 'hi' ? 'स्वास्थ्य केंद्र खोजें' : 'Find Care'}
          </span>
          <span className="block text-xs text-[#5C4738]">
            {lang === 'hi' ? 'दूरी, समय और परिवहन मदद' : 'Distances & transport help'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('learn')}
          className="rounded-2xl border border-[#784822]/20 bg-white p-4 text-left hover:border-[#D99B00] transition-colors min-h-[72px]"
        >
          <BookOpen className="w-6 h-6 text-[#B45309] mb-2" />
          <span className="block text-sm font-bold text-[#23170F]">
            {lang === 'hi' ? 'सीखें (कब जाएँ)' : 'Learn Danger Signs'}
          </span>
          <span className="block text-xs text-[#5C4738]">
            {lang === 'hi' ? 'ऑडियो के साथ सरल जानकारी' : 'Audio cards in Hindi'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('worker')}
          className="rounded-2xl border border-[#784822]/20 bg-white p-4 text-left hover:border-[#C4512C] transition-colors min-h-[72px]"
        >
          <UserCheck className="w-6 h-6 text-[#C4512C] mb-2" />
          <span className="block text-sm font-bold text-[#23170F]">
            {lang === 'hi' ? 'आशा कार्यकर्ता मोड' : 'Health Worker Mode'}
          </span>
          <span className="block text-xs text-[#5C4738]">
            {lang === 'hi' ? 'PIN 1234 · अलर्ट और समीक्षा' : 'PIN 1234 · Alerts & review'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('idea')}
          className="rounded-2xl border border-[#784822]/20 bg-white p-4 text-left hover:border-[#23170F] transition-colors min-h-[72px]"
        >
          <ClipboardCheck className="w-6 h-6 text-[#23170F] mb-2" />
          <span className="block text-sm font-bold text-[#23170F]">
            {lang === 'hi' ? 'पायलट आइडिया शीट' : 'Idea Sheet & Pilot'}
          </span>
          <span className="block text-xs text-[#5C4738]">
            {lang === 'hi' ? '1-पेज सारांश और PDF प्रिंट' : '1-page summary & PDF print'}
          </span>
        </button>
      </section>

      {/* Non-diagnostic Safety Banner */}
      <div className="rounded-2xl border border-[#784822]/20 bg-[#F3EAD8]/70 px-5 py-4 text-sm text-[#3F2E21]">
        <strong className="font-bold">
          {lang === 'hi' ? 'सुरक्षा नियम:' : 'Safety Promise:'}
        </strong>{' '}
        {lang === 'hi'
          ? 'साथी कभी किसी बीमारी का नाम नहीं लेता, कोई जांच नहीं करता, और कोई दवा, खुराक या घरेलू नुस्खा नहीं बताता। यह केवल सही स्वास्थ्य दरवाज़े तक पहुँचाता है।'
          : 'Saathi never diagnoses, names diseases, or suggests medicines, dosages, or home remedies. It only guides families to the right health door.'}
      </div>
    </div>
  );
}
