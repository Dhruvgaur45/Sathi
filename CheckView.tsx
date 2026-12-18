import {useEffect, useRef, useState} from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Baby,
  CheckCircle2,
  Droplets,
  Flame,
  HelpCircle,
  HeartPulse,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Sparkles,
  Thermometer,
  User,
  Users,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import rules from '../data/triage-rules.json';
import {
  BOOLEAN_CHECK_SIGN_KEYS,
  buildRuleEngineInputsFromSigns,
  getPatientAwareFallbackQuestion,
  type BooleanCheckSignKey,
  type CheckSignsPayload,
  type TriStateSign,
} from '../lib/checkAiValidator';
import {createSpeechRecognition, speakText, stopSpeaking} from '../lib/speech';
import {
  evaluateTriage,
  getQuestionsForGroup,
  type RuleQuestion,
} from '../lib/triageEngine';
import {
  extractCheckSignsWithSaathi,
  interpretCheckAnswerWithSaathi,
  rewriteCheckQuestionsWithSaathi,
} from '../services/geminiService';
import {AiBadge} from './AiBadge';
import type {
  AnswerValue,
  CheckPrefill,
  DurationValue,
  Language,
  PatientGroup,
  TriageResult,
} from '../lib/types';

interface CheckViewProps {
  lang: Language;
  preferMicOnStart?: boolean;
  initialPrefill?: CheckPrefill | null;
  onComplete: (patientGroup: PatientGroup, result: TriageResult) => void;
}

const GROUP_OPTIONS: Array<{
  id: PatientGroup;
  labelHi: string;
  labelEn: string;
  subHi: string;
  subEn: string;
  icon: typeof Baby;
}> = [
  {
    id: 'child_under_5',
    labelHi: '5 साल से छोटा बच्चा',
    labelEn: 'Child under 5',
    subHi: 'शिशु या छोटा बच्चा',
    subEn: 'Infant or young child',
    icon: Baby,
  },
  {
    id: 'adult',
    labelHi: 'वयस्क (18–59 वर्ष)',
    labelEn: 'Adult',
    subHi: 'महिला या पुरुष',
    subEn: 'Young or middle-aged adult',
    icon: User,
  },
  {
    id: 'elder',
    labelHi: 'बुज़ुर्ग (60+ वर्ष)',
    labelEn: 'Elder',
    subHi: 'वरिष्ठ परिवारजन',
    subEn: 'Senior family member',
    icon: Users,
  },
  {
    id: 'pregnant',
    labelHi: 'गर्भवती महिला',
    labelEn: 'Pregnant woman',
    subHi: 'मातृ देखभाल',
    subEn: 'Maternal care',
    icon: HeartPulse,
  },
];

const SIGN_SUMMARY_LABELS: Record<
  BooleanCheckSignKey,
  {hi: string; en: string}
> = {
  breathing_trouble: {
    hi: 'साँस में तकलीफ़ / तेज़ साँस',
    en: 'Breathing trouble',
  },
  heavy_bleeding: {
    hi: 'ज़्यादा खून बहना',
    en: 'Heavy bleeding',
  },
  fits: {
    hi: 'झटके आना या बेहोशी',
    en: 'Fits or unconsciousness',
  },
  cannot_drink: {
    hi: 'पानी / दूध न पी पाना या उल्टी',
    en: 'Cannot drink / feed',
  },
  pregnancy_danger: {
    hi: 'गर्भावस्था के खतरे के संकेत',
    en: 'Pregnancy warning signs',
  },
  injury_burn: {
    hi: 'गहरी चोट, जलना या काटना',
    en: 'Injury, burn, or bite',
  },
};

const ICON_MAP: Record<string, typeof Wind> = {
  fast_breathing: Wind,
  unconscious: Zap,
  bleeding: Droplets,
  cannot_drink: AlertTriangle,
  pregnancy_warning: HeartPulse,
  severe_injury: Flame,
  fever: Thermometer,
  mild_cough: Wind,
  stomach_upset: User,
};

function mergeIconsIntoSigns(
  baseSigns: CheckSignsPayload,
  icons: string[],
): {signs: CheckSignsPayload; feverIconSelected: boolean} {
  const merged: CheckSignsPayload = {...baseSigns};
  if (icons.includes('fast_breathing') && !merged.breathing_trouble) {
    merged.breathing_trouble = 'yes';
  }
  if (icons.includes('bleeding') && !merged.heavy_bleeding) {
    merged.heavy_bleeding = 'yes';
  }
  if (icons.includes('unconscious') && !merged.fits) {
    merged.fits = 'yes';
  }
  if (icons.includes('cannot_drink') && !merged.cannot_drink) {
    merged.cannot_drink = 'yes';
  }
  if (icons.includes('pregnancy_warning') && !merged.pregnancy_danger) {
    merged.pregnancy_danger = 'yes';
  }
  if (icons.includes('severe_injury') && !merged.injury_burn) {
    merged.injury_burn = 'yes';
  }
  return {
    signs: merged,
    feverIconSelected: icons.includes('fever'),
  };
}

export function CheckView({
  lang,
  preferMicOnStart = false,
  initialPrefill = null,
  onComplete,
}: CheckViewProps) {
  const [step, setStep] = useState<1 | 2 | 3>(initialPrefill ? 2 : 1);
  const [patientGroup, setPatientGroup] = useState<PatientGroup | null>(
    initialPrefill?.patientGroup ?? null,
  );
  const [ageYears, setAgeYears] = useState('');
  const [spokenText, setSpokenText] = useState(
    initialPrefill?.spokenText ?? '',
  );
  const [selectedIcons, setSelectedIcons] = useState<string[]>(
    initialPrefill?.selectedIcons ?? [],
  );
  const [greeterReply] = useState<string | null>(
    initialPrefill?.replyText ?? null,
  );
  const [isListening, setIsListening] = useState(false);
  const [micNotice, setMicNotice] = useState<string | null>(null);

  // Step 2 AI extraction & "What I understood" confirmation state
  const [extracting, setExtracting] = useState(false);
  const [summaryReady, setSummaryReady] = useState(false);
  const [understoodSigns, setUnderstoodSigns] = useState<CheckSignsPayload>({});
  const [feverPresence, setFeverPresence] = useState<TriStateSign | undefined>(
    undefined,
  );
  const [summaryAiGenerated, setSummaryAiGenerated] = useState(false);
  const [summaryUsedFallback, setSummaryUsedFallback] = useState(false);

  // Step 3 Smart Questioning state
  const [remainingQuestions, setRemainingQuestions] = useState<RuleQuestion[]>([]);
  const [skippedCount, setSkippedCount] = useState(0);
  const [rewrittenQuestions, setRewrittenQuestions] = useState<
    Record<string, string>
  >({});
  const [questionsAiGenerated, setQuestionsAiGenerated] = useState(false);
  const [preparingQuestions, setPreparingQuestions] = useState(false);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<
    Record<string, AnswerValue | DurationValue>
  >({});
  const [confirmedPositiveSigns, setConfirmedPositiveSigns] = useState<string[]>(
    [],
  );
  const [autoSpeak, setAutoSpeak] = useState(true);

  // Step 3 vague/free-speech answer input
  const [step3AnswerInput, setStep3AnswerInput] = useState('');
  const [step3Listening, setStep3Listening] = useState(false);
  const [interpretingAnswer, setInterpretingAnswer] = useState(false);
  const [interpretedNotice, setInterpretedNotice] = useState<string | null>(
    null,
  );

  const recognitionRef = useRef<ReturnType<typeof createSpeechRecognition>>(null);

  const currentQuestion = remainingQuestions[questionIndex];
  const currentQuestionPrompt = currentQuestion
    ? rewrittenQuestions[currentQuestion.id] ??
      getPatientAwareFallbackQuestion({
        questionId: currentQuestion.id,
        patientGroup: patientGroup ?? 'adult',
        language: lang,
        defaultHi: currentQuestion.questionHi,
        defaultEn: currentQuestion.questionEn,
      })
    : '';

  useEffect(() => {
    if (step === 3 && currentQuestion && autoSpeak && currentQuestionPrompt) {
      speakText(currentQuestionPrompt, lang);
    }
    return () => {
      stopSpeaking();
    };
  }, [step, questionIndex, currentQuestion, currentQuestionPrompt, autoSpeak, lang]);

  useEffect(() => {
    if (step === 2 && preferMicOnStart && !spokenText) {
      const rec = createSpeechRecognition();
      if (!rec) {
        setMicNotice(
          lang === 'hi'
            ? 'इस ब्राउज़र में बोलकर लिखने की सुविधा उपलब्ध नहीं है — नीचे लिखें या चित्र दबाकर चुनें।'
            : 'Voice input is unavailable in this browser — type or tap symptom icons below.',
        );
      }
    }
  }, [step, preferMicOnStart, lang, spokenText]);

  const startVoiceListening = (mode: 'step2' | 'step3') => {
    setMicNotice(null);
    const rec = createSpeechRecognition();
    if (!rec) {
      setMicNotice(
        lang === 'hi'
          ? 'माइक उपलब्ध नहीं है — कृपया नीचे लिखें या बटन दबाकर चुनें।'
          : 'Microphone unavailable — please type below or tap the buttons.',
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
      if (mode === 'step2') {
        setIsListening(false);
        if (transcript) {
          setSpokenText((prev) => (prev ? `${prev} ${transcript}` : transcript));
          setSummaryReady(false);
        }
      } else {
        setStep3Listening(false);
        if (transcript) {
          setStep3AnswerInput(transcript);
        }
      }
    };

    rec.onerror = (event) => {
      setIsListening(false);
      setStep3Listening(false);
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setMicNotice(
          lang === 'hi'
            ? 'माइक की अनुमति नहीं मिली — कोई बात नहीं, नीचे लिखकर या बटन दबाकर चुनें।'
            : 'Microphone permission denied — please type or tap the buttons below.',
        );
      } else {
        setMicNotice(
          lang === 'hi'
            ? 'आवाज़ साफ़ नहीं मिली — कृपया नीचे टाइप करें या बटन दबाएँ।'
            : 'Could not capture audio clearly — please type or tap below.',
        );
      }
    };

    rec.onend = () => {
      setIsListening(false);
      setStep3Listening(false);
    };

    try {
      if (mode === 'step2') setIsListening(true);
      else setStep3Listening(true);
      rec.start();
    } catch {
      setIsListening(false);
      setStep3Listening(false);
    }
  };

  const stopVoiceListening = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore
    }
    setIsListening(false);
    setStep3Listening(false);
  };

  const toggleSymptomIcon = (id: string) => {
    setSummaryReady(false);
    setSelectedIcons((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const analyzeFreeSpeechIntoSummary = async () => {
    if (!patientGroup) return;
    stopVoiceListening();
    setExtracting(true);
    setMicNotice(null);

    try {
      const trimmed = spokenText.trim();
      let extracted: CheckSignsPayload = {};
      let aiOk = false;
      let fallbackUsed = false;

      if (trimmed) {
        const res = await extractCheckSignsWithSaathi({
          text: trimmed,
          patientGroup,
          language: lang,
        });
        extracted = res.signs;
        aiOk = res.isAiGenerated;
        fallbackUsed = res.usedFallback;
      }

      const {signs: merged, feverIconSelected} = mergeIconsIntoSigns(
        extracted,
        selectedIcons,
      );

      // Remove pregnancy_danger if patient is not pregnant
      if (patientGroup !== 'pregnant') {
        delete merged.pregnancy_danger;
      }

      setUnderstoodSigns(merged);

      // If fever mentioned via text ("bukhar") or icon without exact days, remember feverPresence='yes'
      const textHasFever = /fever|bukhar|bukhaar|hot|बुखार|गरम/i.test(trimmed);
      if (typeof merged.fever_days === 'number') {
        setFeverPresence(merged.fever_days === 0 ? 'no' : 'yes');
      } else if (feverIconSelected || textHasFever) {
        setFeverPresence('yes');
      } else {
        setFeverPresence(undefined);
      }

      setSummaryAiGenerated(aiOk);
      setSummaryUsedFallback(fallbackUsed);
      setSummaryReady(true);
    } finally {
      setExtracting(false);
    }
  };

  const updateSummarySign = (
    key: BooleanCheckSignKey,
    val: TriStateSign | 'unmentioned',
  ) => {
    setUnderstoodSigns((prev) => {
      const next = {...prev};
      if (val === 'unmentioned') {
        delete next[key];
      } else {
        next[key] = val;
      }
      return next;
    });
  };

  const updateSummaryFever = (
    mode: 'unmentioned' | 'no' | 'unsure' | '1' | '2' | '3',
  ) => {
    setUnderstoodSigns((prev) => {
      const next = {...prev};
      if (mode === 'unmentioned') {
        delete next.fever_days;
        setFeverPresence(undefined);
      } else if (mode === 'no') {
        next.fever_days = 0;
        setFeverPresence('no');
      } else if (mode === 'unsure') {
        delete next.fever_days;
        setFeverPresence('unsure');
      } else {
        next.fever_days = Number(mode);
        setFeverPresence('yes');
      }
      return next;
    });
  };

  const proceedToSmartQuestions = async (
    useCurrentSummary: boolean,
  ) => {
    if (!patientGroup) return;
    stopVoiceListening();

    const allQuestions = getQuestionsForGroup(patientGroup);

    let prefilledAnswers: Record<string, AnswerValue | DurationValue> = {};
    let positiveSigns: string[] = [];
    let answeredIds = new Set<string>();

    if (useCurrentSummary) {
      const built = buildRuleEngineInputsFromSigns({
        signs: understoodSigns,
        feverPresence,
      });
      prefilledAnswers = built.prefilledAnswers;
      positiveSigns = built.positiveSigns;
      answeredIds = built.answeredQuestionIds;
    }

    const unanswered = allQuestions.filter((q) => !answeredIds.has(q.id));

    // If every rule-engine question was already answered & confirmed in summary, evaluate immediately!
    if (unanswered.length === 0) {
      stopSpeaking();
      const result = evaluateTriage({
        patientGroup,
        ageYears,
        spokenText,
        selectedSymptomIds: selectedIcons,
        extractedDangerSigns: positiveSigns,
        answers: prefilledAnswers,
      });
      onComplete(patientGroup, result);
      return;
    }

    setPreparingQuestions(true);
    try {
      const rwRes = await rewriteCheckQuestionsWithSaathi({
        questions: unanswered.map((q) => ({
          id: q.id,
          defaultHi: q.questionHi,
          defaultEn: q.questionEn,
        })),
        patientGroup,
        language: lang,
      });

      setAnswers(prefilledAnswers);
      setConfirmedPositiveSigns(positiveSigns);
      setRemainingQuestions(unanswered);
      setSkippedCount(allQuestions.length - unanswered.length);
      setRewrittenQuestions(rwRes.rewritten);
      setQuestionsAiGenerated(rwRes.isAiGenerated);
      setQuestionIndex(0);
      setInterpretedNotice(null);
      setStep3AnswerInput('');
      setStep(3);
    } finally {
      setPreparingQuestions(false);
    }
  };

  const handleStep2PrimaryAction = async () => {
    const hasInput = spokenText.trim().length > 0 || selectedIcons.length > 0;
    if (hasInput && !summaryReady) {
      await analyzeFreeSpeechIntoSummary();
      return;
    }
    await proceedToSmartQuestions(summaryReady);
  };

  const handleAnswer = (value: AnswerValue | DurationValue) => {
    if (!currentQuestion || !patientGroup) return;
    const updatedAnswers = {
      ...answers,
      [currentQuestion.id]: value,
    };
    setAnswers(updatedAnswers);
    setStep3AnswerInput('');
    setInterpretedNotice(null);

    if (questionIndex + 1 < remainingQuestions.length) {
      setQuestionIndex(questionIndex + 1);
    } else {
      stopSpeaking();
      const result = evaluateTriage({
        patientGroup,
        ageYears,
        spokenText,
        selectedSymptomIds: selectedIcons,
        extractedDangerSigns: confirmedPositiveSigns,
        answers: updatedAnswers,
      });
      onComplete(patientGroup, result);
    }
  };

  const handleStep3FreeformSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentQuestion || !step3AnswerInput.trim()) return;

    setInterpretingAnswer(true);
    try {
      const res = await interpretCheckAnswerWithSaathi({
        answerText: step3AnswerInput.trim(),
        questionText: currentQuestionPrompt,
        language: lang,
      });

      const mappedValue: AnswerValue =
        res.answer === 'yes'
          ? 'yes'
          : res.answer === 'no'
            ? 'no'
            : 'unknown';

      setInterpretedNotice(
        res.answer === 'unsure'
          ? lang === 'hi'
            ? 'अस्पष्ट जवाब ("अनिश्चित") को सुरक्षा के लिए आगे बढ़ाया गया।'
            : 'Unclear / vague answer mapped to Unsure for safety escalation.'
          : null,
      );

      handleAnswer(mappedValue);
    } finally {
      setInterpretingAnswer(false);
    }
  };

  const handleQuestionBack = () => {
    stopSpeaking();
    setInterpretedNotice(null);
    if (questionIndex > 0) {
      setQuestionIndex(questionIndex - 1);
    } else {
      setStep(2);
    }
  };

  const resetCheck = () => {
    stopSpeaking();
    stopVoiceListening();
    setStep(1);
    setPatientGroup(null);
    setAgeYears('');
    setSpokenText('');
    setSelectedIcons([]);
    setSummaryReady(false);
    setUnderstoodSigns({});
    setFeverPresence(undefined);
    setRemainingQuestions([]);
    setSkippedCount(0);
    setRewrittenQuestions({});
    setAnswers({});
    setConfirmedPositiveSigns([]);
    setQuestionIndex(0);
    setMicNotice(null);
    setInterpretedNotice(null);
    setStep3AnswerInput('');
  };

  const visibleBooleanSignKeys = BOOLEAN_CHECK_SIGN_KEYS.filter(
    (k) => k !== 'pregnancy_danger' || patientGroup === 'pregnant',
  );

  const currentFeverState: 'unmentioned' | 'no' | 'unsure' | '1' | '2' | '3' =
    typeof understoodSigns.fever_days === 'number'
      ? understoodSigns.fever_days === 0
        ? 'no'
        : understoodSigns.fever_days >= 3
          ? '3'
          : understoodSigns.fever_days === 2
            ? '2'
            : '1'
      : feverPresence === 'unsure'
        ? 'unsure'
        : feverPresence === 'yes'
          ? '1'
          : 'unmentioned';

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {/* Step Header */}
      <div className="rounded-2xl border border-[#784822]/20 bg-white p-4 sm:p-5 flex items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold text-[#A83E1D]">
            {lang === 'hi'
              ? `जाँच चरण ${step} / 3 · सुनें (Listen)`
              : `Check Step ${step} of 3 · Listen`}
          </p>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#23170F]">
            {step === 1 &&
              (lang === 'hi' ? 'किसे परेशानी है?' : 'Who is unwell?')}
            {step === 2 &&
              (lang === 'hi' ? 'अपने शब्दों में बताएँ या चुनें' : 'Describe or tap signs')}
            {step === 3 &&
              (lang === 'hi' ? 'बचे हुए ज़रूरी सवाल' : 'Remaining safety questions')}
          </h1>
        </div>
        <button
          type="button"
          onClick={resetCheck}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#784822]/20 bg-[#FBF7EE] px-3 py-2 text-xs font-bold text-[#5C4738] hover:text-[#23170F] min-h-[44px] whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-4 h-4" />
          {lang === 'hi' ? 'नया शुरू करें' : 'Restart'}
        </button>
      </div>

      {/* STEP 1: Choose Patient Group + Optional Age */}
      {step === 1 && (
        <div className="rounded-3xl border border-[#784822]/20 bg-white p-5 sm:p-7 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {GROUP_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const selected = patientGroup === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPatientGroup(opt.id)}
                  className={`flex items-center gap-4 rounded-2xl border-2 p-4 text-left transition-all min-h-[82px] ${
                    selected
                      ? 'border-[#C4512C] bg-[#FFF5EB] shadow-sm'
                      : 'border-[#784822]/15 bg-[#FBF7EE] hover:border-[#C4512C]/50'
                  }`}
                >
                  <span
                    className={`flex h-12 w-12 items-center justify-center rounded-2xl shrink-0 ${
                      selected
                        ? 'bg-[#C4512C] text-white'
                        : 'bg-[#F2B705]/30 text-[#23170F]'
                    }`}
                  >
                    <Icon className="w-6 h-6" />
                  </span>
                  <span>
                    <span className="block text-base font-extrabold text-[#23170F]">
                      {lang === 'hi' ? opt.labelHi : opt.labelEn}
                    </span>
                    <span className="block text-xs text-[#5C4738]">
                      {lang === 'hi' ? opt.subHi : opt.subEn}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="space-y-2">
            <label
              htmlFor="optional-age"
              className="block text-sm font-bold text-[#23170F]"
            >
              {lang === 'hi' ? 'उम्र (वैकल्पिक — चाहें तो लिखें)' : 'Age (optional)'}
            </label>
            <input
              id="optional-age"
              type="text"
              inputMode="numeric"
              value={ageYears}
              onChange={(e) => setAgeYears(e.target.value)}
              placeholder={lang === 'hi' ? 'उदाहरण: 3 साल या 6 महीने' : 'e.g., 3 years or 6 months'}
              className="w-full rounded-xl border border-[#784822]/25 bg-[#FBF7EE] px-4 py-3 text-base text-[#23170F] focus:outline-none focus:ring-2 focus:ring-[#C4512C]"
            />
          </div>

          <button
            type="button"
            disabled={!patientGroup}
            onClick={() => setStep(2)}
            className="w-full flex items-center justify-center gap-2 rounded-2xl bg-[#C4512C] disabled:bg-[#C4512C]/40 hover:bg-[#A83E1D] text-white font-bold py-4 px-6 text-base transition-colors min-h-[54px]"
          >
            {lang === 'hi' ? 'आगे बढ़ें' : 'Continue'}
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* STEP 2: Free Speech to Signs + "What I understood" Summary Card */}
      {step === 2 && (
        <div className="rounded-3xl border border-[#784822]/20 bg-white p-5 sm:p-7 space-y-6">
          {patientGroup && (
            <div className="rounded-2xl border border-[#2B7A4B]/30 bg-[#EDF7F1] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-extrabold uppercase tracking-wide text-[#1E5B37]">
                  {lang === 'hi'
                    ? 'चुना गया व्यक्ति'
                    : 'Selected person'}
                </p>
                <p className="text-sm font-bold text-[#23170F]">
                  {(() => {
                    const matched = GROUP_OPTIONS.find((g) => g.id === patientGroup);
                    return matched
                      ? lang === 'hi'
                        ? matched.labelHi
                        : matched.labelEn
                      : patientGroup;
                  })()}
                </p>
                {greeterReply && (
                  <p className="text-sm text-[#23170F] leading-relaxed">
                    {greeterReply}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="self-start sm:self-center rounded-xl border border-[#2B7A4B]/35 bg-white px-3.5 py-2 text-xs font-bold text-[#1E5B37] hover:bg-[#FBF7EE] min-h-[40px] whitespace-nowrap shrink-0"
              >
                {lang === 'hi' ? 'बदलें' : 'Change'}
              </button>
            </div>
          )}

          {/* Voice / Free-Speech Input Box */}
          <div className="rounded-2xl border border-[#784822]/20 bg-[#FBF7EE] p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-[#23170F]">
                  {lang === 'hi'
                    ? 'अपने शब्दों में बोलें या लिखें'
                    : 'Describe in your own words (voice or type)'}
                </h2>
                <p className="text-xs text-[#5C4738]">
                  {lang === 'hi'
                    ? 'जैसे "2 दिन से बुखार है, साँस ठीक है, पर पानी थोड़ा-थोड़ा पी रहा है"'
                    : 'e.g. "2 din se bukhar hai, saans theek hai, paani thoda thoda pi raha hai"'}
                </p>
              </div>
              <button
                type="button"
                onClick={
                  isListening
                    ? stopVoiceListening
                    : () => startVoiceListening('step2')
                }
                className={`inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-bold min-h-[48px] whitespace-nowrap shrink-0 transition-colors ${
                  isListening
                    ? 'bg-[#B91C1C] text-white'
                    : 'bg-[#F2B705] hover:bg-[#D99B00] text-[#23170F]'
                }`}
              >
                {isListening ? (
                  <>
                    <MicOff className="w-5 h-5" />
                    {lang === 'hi' ? 'सुनना रोकें' : 'Stop Listening'}
                  </>
                ) : (
                  <>
                    <Mic className="w-5 h-5" />
                    {lang === 'hi' ? 'माइक से बोलें' : 'Tap to Speak'}
                  </>
                )}
              </button>
            </div>

            {micNotice && (
              <div
                role="status"
                className="rounded-xl border border-[#D99B00]/40 bg-[#FFF8DC] px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[#5C3D00]"
              >
                {micNotice}
              </div>
            )}

            <textarea
              aria-label={lang === 'hi' ? 'लक्षण लिखें या बोलें' : 'Describe symptoms'}
              rows={2}
              value={spokenText}
              onChange={(e) => {
                setSpokenText(e.target.value);
                setSummaryReady(false);
              }}
              placeholder={
                lang === 'hi'
                  ? 'यहाँ बोलने पर शब्द दिखेंगे, या आप लिख भी सकते हैं...'
                  : 'Spoken words appear here, or you can type here...'
              }
              className="w-full rounded-xl border border-[#784822]/25 bg-white px-4 py-3 text-base text-[#23170F] focus:outline-none focus:ring-2 focus:ring-[#C4512C]"
            />

            {(spokenText.trim() || selectedIcons.length > 0) && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={extracting}
                  onClick={analyzeFreeSpeechIntoSummary}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#23170F] hover:bg-[#3F2E21] text-white px-4 py-2.5 text-xs sm:text-sm font-bold min-h-[44px]"
                >
                  <Sparkles className="w-4 h-4 text-[#F2B705]" />
                  {extracting
                    ? lang === 'hi'
                      ? 'लक्षण समझ रहा है...'
                      : 'Understanding...'
                    : lang === 'hi'
                      ? 'मैंने क्या समझा देखें'
                      : 'Extract & Check Summary'}
                </button>
                {extracting && <AiBadge lang={lang} isLoading />}
              </div>
            )}
          </div>

          {/* "What I understood" Summary Card (Family can verify and correct before continuing) */}
          {summaryReady && (
            <section
              id="what-i-understood-card"
              aria-label={
                lang === 'hi' ? 'मैंने क्या समझा' : 'What I understood'
              }
              className="rounded-2xl border-2 border-[#C4512C]/40 bg-[#FFFDF9] p-4 sm:p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base sm:text-lg font-extrabold text-[#23170F]">
                    {lang === 'hi'
                      ? 'मैंने क्या समझा (ज़रूरत हो तो सुधारें)'
                      : 'What I understood (tap to correct)'}
                  </h2>
                  <p className="text-xs text-[#5C4738]">
                    {lang === 'hi'
                      ? 'जो बातें पहले से तय हैं उनके सवाल छूट जाएँगे; केवल बचे हुए सवाल पूछे जाएँगे।'
                      : 'Confirmed items skip repeated questions. "Unsure" escalates safely in the rule engine.'}
                  </p>
                </div>
                <AiBadge
                  lang={lang}
                  isAiGenerated={summaryAiGenerated}
                  usedFallback={summaryUsedFallback}
                />
              </div>

              <div className="space-y-2.5">
                {visibleBooleanSignKeys.map((key) => {
                  const val = understoodSigns[key];
                  const label = SIGN_SUMMARY_LABELS[key];
                  return (
                    <div
                      key={key}
                      className="rounded-xl border border-[#784822]/15 bg-white p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <span className="text-sm font-bold text-[#23170F]">
                        {lang === 'hi' ? label.hi : label.en}
                      </span>
                      <div className="grid grid-cols-4 gap-1.5 shrink-0">
                        {(
                          [
                            {id: 'yes', hi: 'हाँ', en: 'Yes'},
                            {id: 'no', hi: 'नहीं', en: 'No'},
                            {id: 'unsure', hi: 'अस्पष्ट', en: 'Unsure'},
                            {id: 'unmentioned', hi: 'पूछें', en: 'Ask'},
                          ] as const
                        ).map((opt) => {
                          const active =
                            opt.id === 'unmentioned'
                              ? val === undefined
                              : val === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              aria-pressed={active}
                              onClick={() => updateSummarySign(key, opt.id)}
                              className={`rounded-lg border px-2.5 py-1.5 text-xs font-bold min-h-[44px] transition-colors ${
                                active
                                  ? opt.id === 'yes'
                                    ? 'border-[#B91C1C] bg-[#B91C1C] text-white'
                                    : opt.id === 'no'
                                      ? 'border-[#2B7A4B] bg-[#2B7A4B] text-white'
                                      : opt.id === 'unsure'
                                        ? 'border-[#D99B00] bg-[#F2B705] text-[#23170F]'
                                        : 'border-[#784822] bg-[#F3EAD8] text-[#23170F]'
                                  : 'border-[#784822]/20 bg-[#FBF7EE] text-[#5C4738] hover:border-[#C4512C]'
                              }`}
                            >
                              {lang === 'hi' ? opt.hi : opt.en}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                {/* Fever & Days Row */}
                <div className="rounded-xl border border-[#784822]/15 bg-white p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <span className="text-sm font-bold text-[#23170F]">
                    {lang === 'hi' ? 'बुखार / कितने दिन' : 'Fever & days'}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        {id: 'no', hi: 'नहीं (0)', en: 'No (0)'},
                        {id: '1', hi: '1 दिन', en: '1 day'},
                        {id: '2', hi: '2 दिन', en: '2 days'},
                        {id: '3', hi: '3+ दिन', en: '3+ days'},
                        {id: 'unsure', hi: 'अस्पष्ट', en: 'Unsure'},
                        {id: 'unmentioned', hi: 'पूछें', en: 'Ask'},
                      ] as const
                    ).map((opt) => {
                      const active = currentFeverState === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => updateSummaryFever(opt.id)}
                          className={`rounded-lg border px-2.5 py-1.5 text-xs font-bold min-h-[44px] transition-colors ${
                            active
                              ? opt.id === 'no'
                                ? 'border-[#2B7A4B] bg-[#2B7A4B] text-white'
                                : opt.id === 'unsure'
                                  ? 'border-[#D99B00] bg-[#F2B705] text-[#23170F]'
                                  : opt.id === 'unmentioned'
                                    ? 'border-[#784822] bg-[#F3EAD8] text-[#23170F]'
                                    : 'border-[#C4512C] bg-[#C4512C] text-white'
                              : 'border-[#784822]/20 bg-[#FBF7EE] text-[#5C4738] hover:border-[#C4512C]'
                          }`}
                        >
                          {lang === 'hi' ? opt.hi : opt.en}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Symptom Icons Grid (Tap-only always works) */}
          <div className="space-y-3">
            <h2 className="text-base font-extrabold text-[#23170F]">
              {lang === 'hi'
                ? 'या नीचे दिए चित्रों पर टैप करें (जो भी दिख रहा हो):'
                : 'Or tap any signs you see:'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {rules.symptomIcons.map((item) => {
                const Icon = ICON_MAP[item.id] || AlertTriangle;
                const active = selectedIcons.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleSymptomIcon(item.id)}
                    className={`flex items-center gap-3 rounded-2xl border-2 p-3.5 text-left transition-all min-h-[64px] ${
                      active
                        ? 'border-[#C4512C] bg-[#FFF5EB]'
                        : 'border-[#784822]/15 bg-[#FBF7EE] hover:border-[#C4512C]/40'
                    }`}
                  >
                    <span
                      className={`flex h-10 w-10 items-center justify-center rounded-xl shrink-0 ${
                        active
                          ? 'bg-[#C4512C] text-white'
                          : item.dangerTier === 'red'
                            ? 'bg-[#B91C1C]/10 text-[#B91C1C]'
                            : item.dangerTier === 'amber'
                              ? 'bg-[#F2B705]/25 text-[#92400E]'
                              : 'bg-[#2B7A4B]/15 text-[#1E5B37]'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </span>
                    <span className="text-sm font-bold text-[#23170F] leading-snug">
                      {lang === 'hi' ? item.labelHi : item.labelEn}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center justify-center gap-2 rounded-2xl border border-[#784822]/25 bg-[#FBF7EE] px-5 py-4 text-base font-bold text-[#23170F] hover:bg-[#F3EAD8] min-h-[54px]"
            >
              <ArrowLeft className="w-5 h-5" />
              {lang === 'hi' ? 'पीछे' : 'Back'}
            </button>
            <button
              type="button"
              disabled={extracting || preparingQuestions}
              onClick={handleStep2PrimaryAction}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#C4512C] hover:bg-[#A83E1D] text-white px-6 py-4 text-base font-bold min-h-[54px]"
            >
              {extracting || preparingQuestions
                ? lang === 'hi'
                  ? 'तैयार हो रहा है...'
                  : 'Preparing...'
                : summaryReady
                  ? lang === 'hi'
                    ? 'पुष्टि करें व बचे सवाल पूछें'
                    : 'Confirm & Ask Remaining'
                  : spokenText.trim() || selectedIcons.length > 0
                    ? lang === 'hi'
                      ? 'समझें व सारांश देखें'
                      : 'Review What I Understood'
                    : lang === 'hi'
                      ? 'सवाल शुरू करें'
                      : 'Next: Quick Questions'}
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: Smart Remaining Questions, Tailored to Patient Type + Read Aloud + Vague Answers */}
      {step === 3 && currentQuestion && (
        <div className="rounded-3xl border border-[#784822]/20 bg-white p-5 sm:p-8 space-y-6">
          {(skippedCount > 0 || questionsAiGenerated) && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#2B7A4B]/25 bg-[#EDF7F1] px-4 py-2.5">
              <span className="text-xs font-bold text-[#1E5B37]">
                {skippedCount > 0
                  ? lang === 'hi'
                    ? `आपकी बात से ${skippedCount} सवाल पहले ही भर दिए गए हैं — केवल बचे हुए सवाल पूछ रहे हैं।`
                    : `${skippedCount} question(s) skipped based on what you already shared.`
                  : lang === 'hi'
                    ? 'सवाल सरल भाषा में तैयार किए गए हैं।'
                    : 'Questions tailored clearly for this person.'}
              </span>
              {questionsAiGenerated && <AiBadge lang={lang} isAiGenerated />}
            </div>
          )}

          {interpretedNotice && (
            <div
              role="status"
              className="rounded-xl border border-[#D99B00]/40 bg-[#FFF8DC] px-4 py-2.5 text-xs font-semibold text-[#5C3D00]"
            >
              {interpretedNotice}
            </div>
          )}

          {/* Progress bar + Audio toggle */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs sm:text-sm font-bold text-[#5C4738]">
              <span className="font-mono-tabular">
                {lang === 'hi'
                  ? `सवाल ${questionIndex + 1} / ${remainingQuestions.length}`
                  : `Question ${questionIndex + 1} of ${remainingQuestions.length}`}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => speakText(currentQuestionPrompt, lang)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#784822]/20 bg-[#FBF7EE] px-3 py-1.5 text-xs font-bold text-[#23170F] min-h-[38px]"
                >
                  <Volume2 className="w-4 h-4 text-[#C4512C]" />
                  {lang === 'hi' ? 'सुनें' : 'Read Aloud'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (autoSpeak) stopSpeaking();
                    setAutoSpeak(!autoSpeak);
                  }}
                  aria-label={autoSpeak ? 'Mute auto-read' : 'Enable auto-read'}
                  className="inline-flex items-center justify-center rounded-xl border border-[#784822]/20 bg-[#FBF7EE] p-2 text-[#5C4738] min-h-[38px] min-w-[38px]"
                >
                  {autoSpeak ? (
                    <Volume2 className="w-4 h-4 text-[#2B7A4B]" />
                  ) : (
                    <VolumeX className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
            <div className="h-3 w-full rounded-full bg-[#F3EAD8] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#2B7A4B] transition-all duration-300"
                style={{
                  width: `${Math.round(((questionIndex + 1) / remainingQuestions.length) * 100)}%`,
                }}
              />
            </div>
          </div>

          {/* Rewritten Question Text */}
          <div className="py-3">
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#23170F] leading-snug">
              {currentQuestionPrompt}
            </h2>
          </div>

          {/* Answer Buttons */}
          {currentQuestion.kind === 'yesno' ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => handleAnswer('yes')}
                  className={`flex items-center justify-center gap-2 rounded-2xl border-2 px-5 py-4 text-lg font-extrabold min-h-[64px] transition-colors ${
                    answers[currentQuestion.id] === 'yes'
                      ? 'border-[#C4512C] bg-[#C4512C] text-white'
                      : 'border-[#C4512C]/40 bg-[#FFF5EB] hover:bg-[#C4512C] hover:text-white text-[#7C2D12]'
                  }`}
                >
                  <AlertTriangle className="w-5 h-5" />
                  {lang === 'hi' ? 'हाँ' : 'Yes'}
                </button>

                <button
                  type="button"
                  onClick={() => handleAnswer('no')}
                  className={`flex items-center justify-center gap-2 rounded-2xl border-2 px-5 py-4 text-lg font-extrabold min-h-[64px] transition-colors ${
                    answers[currentQuestion.id] === 'no'
                      ? 'border-[#2B7A4B] bg-[#2B7A4B] text-white'
                      : 'border-[#2B7A4B]/40 bg-[#EDF7F1] hover:bg-[#2B7A4B] hover:text-white text-[#1E5B37]'
                  }`}
                >
                  <CheckCircle2 className="w-5 h-5" />
                  {lang === 'hi' ? 'नहीं' : 'No'}
                </button>

                <button
                  type="button"
                  onClick={() => handleAnswer('unknown')}
                  className={`flex items-center justify-center gap-2 rounded-2xl border-2 px-5 py-4 text-lg font-extrabold min-h-[64px] transition-colors ${
                    answers[currentQuestion.id] === 'unknown'
                      ? 'border-[#D99B00] bg-[#F2B705] text-[#23170F]'
                      : 'border-[#D99B00]/50 bg-[#FFF8DC] hover:bg-[#F2B705] text-[#5C3D00]'
                  }`}
                >
                  <HelpCircle className="w-5 h-5" />
                  {lang === 'hi' ? 'पता नहीं' : "Don't know"}
                </button>
              </div>

              {/* Voice / Free-text Answer Bar (handles vague answers like "thoda thoda" / "pata nahi") */}
              <form
                onSubmit={handleStep3FreeformSubmit}
                className="rounded-2xl border border-[#784822]/15 bg-[#FBF7EE] p-3 flex flex-col sm:flex-row gap-2"
              >
                <button
                  type="button"
                  onClick={
                    step3Listening
                      ? stopVoiceListening
                      : () => startVoiceListening('step3')
                  }
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-bold min-h-[42px] whitespace-nowrap shrink-0 ${
                    step3Listening
                      ? 'bg-[#B91C1C] text-white'
                      : 'bg-[#F2B705] text-[#23170F]'
                  }`}
                >
                  {step3Listening ? (
                    <MicOff className="w-4 h-4" />
                  ) : (
                    <Mic className="w-4 h-4" />
                  )}
                  {lang === 'hi' ? 'बोलें' : 'Speak'}
                </button>
                <input
                  type="text"
                  value={step3AnswerInput}
                  onChange={(e) => setStep3AnswerInput(e.target.value)}
                  placeholder={
                    lang === 'hi'
                      ? 'या लिखें, जैसे "thoda thoda", "pata nahi", "haan"'
                      : 'Or type answer, e.g. "thoda thoda", "pata nahi", "yes"'
                  }
                  className="flex-1 rounded-xl border border-[#784822]/25 bg-white px-3.5 py-2 text-sm text-[#23170F] focus:outline-none focus:ring-2 focus:ring-[#C4512C]"
                />
                <button
                  type="submit"
                  disabled={interpretingAnswer || !step3AnswerInput.trim()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#23170F] hover:bg-[#3F2E21] text-white px-4 py-2 text-xs sm:text-sm font-bold min-h-[42px] disabled:opacity-45 whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5 text-[#F2B705]" />
                  {interpretingAnswer
                    ? lang === 'hi'
                      ? 'समझ रहा...'
                      : 'Checking...'
                    : lang === 'hi'
                      ? 'जवाब भेजें'
                      : 'Send'}
                </button>
              </form>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                {id: '1_day' as DurationValue, hi: '1 दिन से', en: '1 day'},
                {id: '2_days' as DurationValue, hi: '2 दिनों से', en: '2 days'},
                {id: '3_plus' as DurationValue, hi: '3 या ज़्यादा दिनों से', en: '3 or more days'},
                {id: 'unknown' as DurationValue, hi: 'पता नहीं', en: "Don't know"},
              ].map((dur) => (
                <button
                  key={dur.id}
                  type="button"
                  onClick={() => handleAnswer(dur.id)}
                  className={`flex items-center justify-center rounded-2xl border-2 px-5 py-4 text-base font-extrabold min-h-[60px] transition-colors ${
                    answers[currentQuestion.id] === dur.id
                      ? 'border-[#C4512C] bg-[#C4512C] text-white'
                      : 'border-[#784822]/25 bg-[#FBF7EE] hover:border-[#C4512C] text-[#23170F]'
                  }`}
                >
                  {lang === 'hi' ? dur.hi : dur.en}
                </button>
              ))}
            </div>
          )}

          {/* Back button */}
          <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleQuestionBack}
              className="inline-flex items-center gap-2 rounded-xl border border-[#784822]/25 bg-[#FBF7EE] px-4 py-3 text-sm font-bold text-[#23170F] hover:bg-[#F3EAD8] min-h-[46px]"
            >
              <ArrowLeft className="w-4 h-4" />
              {lang === 'hi' ? 'पिछला सवाल' : 'Back'}
            </button>
            <span className="text-xs text-[#5C4738]">
              {lang === 'hi'
                ? '"पता नहीं" या "थोड़ा-थोड़ा" चुनने पर सुरक्षा के लिए स्तर ऊपर बढ़ता है'
                : 'Vague or "Don\'t know" answers escalate upward for safety'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
