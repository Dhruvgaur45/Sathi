import {useEffect, useState} from 'react';
import {
  BarChart3,
  BookOpen,
  ClipboardCheck,
  FileText,
  Home as HomeIcon,
  Languages,
  MapPin,
  Menu,
  PhoneCall,
  Stethoscope,
  Type as TypeIcon,
  UserCheck,
  X,
} from 'lucide-react';
import {CheckView} from './components/CheckView';
import {DashboardView} from './components/DashboardView';
import {FindCareView} from './components/FindCareView';
import {HealthWorkerView} from './components/HealthWorkerView';
import {HomeView} from './components/HomeView';
import {IdeaSheetView} from './components/IdeaSheetView';
import {LearnView} from './components/LearnView';
import {OfflineIndicator} from './components/PWAControls';
import {ResultView} from './components/ResultView';
import {SAMPLE_NUMBERS} from './data/sampleData';
import {
  loadCases,
  loadDailyCounts,
  recordAnonymousOutcome,
  updateCaseRecord,
} from './lib/storage';
import type {
  CaseRecord,
  CaseStatus,
  CheckPrefill,
  DailyOutcomeCount,
  Language,
  PatientGroup,
  TabId,
  TriageResult,
} from './lib/types';

export default function App() {
  const [lang, setLang] = useState<Language>('hi');
  const [largeText, setLargeText] = useState(false);
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [moreOpen, setMoreOpen] = useState(false);

  const [checkSeedKey, setCheckSeedKey] = useState(0);
  const [preferMicOnStart, setPreferMicOnStart] = useState(false);
  const [checkPrefill, setCheckPrefill] = useState<CheckPrefill | null>(null);

  const [lastGroup, setLastGroup] = useState<PatientGroup>('adult');
  const [lastResult, setLastResult] = useState<TriageResult | null>(null);

  const [cases, setCases] = useState<CaseRecord[]>(() => loadCases());
  const [dailyCounts, setDailyCounts] = useState<DailyOutcomeCount[]>(() =>
    loadDailyCounts(),
  );

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    document.documentElement.classList.toggle('large-text', largeText);
  }, [largeText]);

  const navigateTo = (tab: TabId) => {
    setActiveTab(tab);
    setMoreOpen(false);
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const handleStartCheck = (
    preferMic = false,
    prefill: CheckPrefill | null = null,
  ) => {
    if (prefill?.detectedLanguage === 'en') {
      setLang('en');
    } else if (prefill?.detectedLanguage === 'hi') {
      setLang('hi');
    }
    setPreferMicOnStart(preferMic);
    setCheckPrefill(prefill);
    setCheckSeedKey((k) => k + 1);
    navigateTo('check');
  };

  const handleCheckComplete = (group: PatientGroup, result: TriageResult) => {
    setLastGroup(group);
    setLastResult(result);
    const updated = recordAnonymousOutcome(group, result, false);
    setCases(updated.cases);
    setDailyCounts(updated.daily);
    navigateTo('result');
  };

  const handleAlertAsha = (): string => {
    if (!lastResult) return '';
    const updated = recordAnonymousOutcome(lastGroup, lastResult, true);
    setCases(updated.cases);
    setDailyCounts(updated.daily);
    return updated.newCaseId;
  };

  const handleUpdateCase = (
    caseId: string,
    patch: {status?: CaseStatus; ashaNote?: string},
  ) => {
    const updated = updateCaseRecord(caseId, patch);
    setCases(updated);
  };

  const primaryTabs: Array<{
    id: TabId;
    hi: string;
    en: string;
    icon: typeof HomeIcon;
  }> = [
    {id: 'home', hi: 'होम', en: 'Home', icon: HomeIcon},
    {id: 'check', hi: 'जाँच', en: 'Check', icon: Stethoscope},
    {id: 'find_care', hi: 'केंद्र', en: 'Find Care', icon: MapPin},
    {id: 'learn', hi: 'सीखें', en: 'Learn', icon: BookOpen},
  ];

  const allTabs: Array<{
    id: TabId;
    hi: string;
    en: string;
    icon: typeof HomeIcon;
  }> = [
    ...primaryTabs,
    {id: 'result', hi: 'परिणाम', en: 'Result', icon: ClipboardCheck},
    {id: 'worker', hi: 'आशा मोड', en: 'Worker Mode', icon: UserCheck},
    {id: 'dashboard', hi: 'डैशबोर्ड', en: 'Dashboard', icon: BarChart3},
    {id: 'idea', hi: 'आइडिया शीट', en: 'Idea Sheet', icon: FileText},
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF7EE] text-[#23170F]">
      {/* Sticky Top Header (<=52px high, 3-zone contract) */}
      <header className="no-print sticky top-0 z-30 h-[52px] border-b border-[#784822]/20 bg-[#FBF7EE]/95 backdrop-blur-md">
        <div className="max-w-6xl mx-auto h-full px-4 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Brand Title */}
          <button
            type="button"
            onClick={() => navigateTo('home')}
            className="text-lg font-extrabold tracking-tight text-[#23170F] whitespace-nowrap shrink-0 flex items-center gap-2 min-h-[44px]"
          >
            <img
              src="/icon.svg"
              alt=""
              className="w-7 h-7 rounded-lg shrink-0"
            />
            <span>{lang === 'hi' ? 'साथी' : 'Saathi'}</span>
          </button>

          {/* Zone 2: Primary Desktop Links */}
          <nav
            aria-label={lang === 'hi' ? 'मुख्य नेविगेशन' : 'Primary navigation'}
            className="hidden md:flex items-center gap-6 text-sm font-bold text-[#5C4738]"
          >
            {primaryTabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => navigateTo(t.id)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors min-h-[44px] flex items-center ${
                  activeTab === t.id
                    ? 'border-[#C4512C] text-[#23170F]'
                    : 'border-transparent hover:text-[#23170F]'
                }`}
              >
                {lang === 'hi' ? t.hi : t.en}
              </button>
            ))}
          </nav>

          {/* Zone 3: Primary Emergency 108 Action on Every Tab */}
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={`tel:${SAMPLE_NUMBERS.emergency108}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white px-3.5 py-1.5 text-xs sm:text-sm font-extrabold shadow-sm whitespace-nowrap shrink-0 min-h-[38px]"
            >
              <PhoneCall className="w-4 h-4" />
              <span>
                {lang === 'hi' ? 'आपातकाल: 108' : 'Emergency: Call 108'}
              </span>
            </a>
          </div>
        </div>
      </header>

      {/* Desktop Secondary Workspace Strip (non-sticky so 0% sticky overhead) */}
      <div className="no-print hidden md:block border-b border-[#784822]/15 bg-[#F3EAD8]/70">
        <div className="max-w-6xl mx-auto px-4 py-2 flex items-center justify-between gap-4">
          <div
            role="tablist"
            aria-label={lang === 'hi' ? 'अतिरिक्त अनुभाग' : 'Additional sections'}
            className="flex items-center gap-1.5 overflow-x-auto"
          >
            {allTabs
              .filter((t) =>
                ['result', 'worker', 'dashboard', 'idea'].includes(t.id),
              )
              .map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => navigateTo(t.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 min-h-[38px] ${
                      active
                        ? 'bg-white text-[#C4512C] shadow-xs border border-[#784822]/20'
                        : 'text-[#5C4738] hover:text-[#23170F] hover:bg-white/60'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {lang === 'hi' ? t.hi : t.en}
                  </button>
                );
              })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLang(lang === 'hi' ? 'en' : 'hi')}
              className="inline-flex items-center gap-1 rounded-lg border border-[#784822]/20 bg-white px-2.5 py-1 text-xs font-bold text-[#23170F] whitespace-nowrap min-h-[34px]"
            >
              <Languages className="w-3.5 h-3.5 text-[#C4512C]" />
              {lang === 'hi' ? 'English' : 'हिन्दी'}
            </button>
            <button
              type="button"
              onClick={() => setLargeText(!largeText)}
              aria-pressed={largeText}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold whitespace-nowrap min-h-[34px] ${
                largeText
                  ? 'border-[#C4512C] bg-[#C4512C] text-white'
                  : 'border-[#784822]/20 bg-white text-[#23170F]'
              }`}
            >
              <TypeIcon className="w-3.5 h-3.5" />
              {lang === 'hi' ? 'बड़ा अक्षर' : 'Large'}
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-5 pb-24 md:pb-10">
        <OfflineIndicator lang={lang} />

        {activeTab === 'home' && (
          <HomeView
            lang={lang}
            onToggleLang={() => setLang(lang === 'hi' ? 'en' : 'hi')}
            largeText={largeText}
            onToggleLargeText={() => setLargeText(!largeText)}
            onStartCheck={handleStartCheck}
            onNavigate={navigateTo}
            hasLastResult={!!lastResult}
          />
        )}

        {activeTab === 'check' && (
          <CheckView
            key={checkSeedKey}
            lang={lang}
            preferMicOnStart={preferMicOnStart}
            initialPrefill={checkPrefill}
            onComplete={handleCheckComplete}
          />
        )}

        {activeTab === 'result' && (
          <ResultView
            lang={lang}
            patientGroup={lastGroup}
            result={lastResult}
            onStartNewCheck={() => handleStartCheck(false)}
            onAlertAsha={handleAlertAsha}
            onOpenWorkerMode={() => navigateTo('worker')}
          />
        )}

        {activeTab === 'find_care' && <FindCareView lang={lang} />}

        {activeTab === 'worker' && (
          <HealthWorkerView
            lang={lang}
            cases={cases}
            onUpdateCase={handleUpdateCase}
          />
        )}

        {activeTab === 'dashboard' && (
          <DashboardView
            lang={lang}
            cases={cases}
            dailyCounts={dailyCounts}
          />
        )}

        {activeTab === 'learn' && <LearnView lang={lang} />}

        {activeTab === 'idea' && <IdeaSheetView lang={lang} />}
      </main>

      {/* Mobile Bottom Tab Bar (60px high; 52+60 = 112px <= 15% of 844px) */}
      <nav
        aria-label={lang === 'hi' ? 'मोबाइल नेविगेशन' : 'Mobile navigation'}
        className="no-print md:hidden fixed bottom-0 left-0 right-0 z-40 h-[60px] bg-white/95 backdrop-blur-md border-t border-[#784822]/20 grid grid-cols-5 items-center"
      >
        {primaryTabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => navigateTo(t.id)}
              className={`flex flex-col items-center justify-center h-full min-h-[44px] ${
                active ? 'text-[#C4512C]' : 'text-[#5C4738]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[11px] font-bold mt-0.5 whitespace-nowrap">
                {lang === 'hi' ? t.hi : t.en}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          className={`flex flex-col items-center justify-center h-full min-h-[44px] ${
            ['result', 'worker', 'dashboard', 'idea'].includes(activeTab)
              ? 'text-[#C4512C]'
              : 'text-[#5C4738]'
          }`}
        >
          <Menu className="w-5 h-5" />
          <span className="text-[11px] font-bold mt-0.5 whitespace-nowrap">
            {lang === 'hi' ? 'और' : 'More'}
          </span>
        </button>
      </nav>

      {/* Mobile "More" Bottom Sheet for Result, Worker Mode, Dashboard, Idea Sheet */}
      {moreOpen && (
        <div
          className="no-print md:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="w-full rounded-t-3xl bg-[#FBF7EE] p-5 pb-8 space-y-4 border-t border-[#784822]/20"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-[#23170F]">
                {lang === 'hi' ? 'अन्य अनुभाग और सेटिंग्स' : 'More Tools & Settings'}
              </h2>
              <button
                type="button"
                aria-label={lang === 'hi' ? 'बंद करें' : 'Close menu'}
                onClick={() => setMoreOpen(false)}
                className="flex items-center justify-center w-11 h-11 rounded-xl bg-white border border-[#784822]/20"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {allTabs
                .filter((t) =>
                  ['result', 'worker', 'dashboard', 'idea'].includes(t.id),
                )
                .map((t) => {
                  const Icon = t.icon;
                  const active = activeTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => navigateTo(t.id)}
                      className={`flex items-center gap-2.5 rounded-2xl border p-3.5 text-left min-h-[56px] ${
                        active
                          ? 'border-[#C4512C] bg-[#FFF5EB] text-[#C4512C]'
                          : 'border-[#784822]/20 bg-white text-[#23170F]'
                      }`}
                    >
                      <Icon className="w-5 h-5 shrink-0" />
                      <span className="text-sm font-bold">
                        {lang === 'hi' ? t.hi : t.en}
                      </span>
                    </button>
                  );
                })}
            </div>

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setLang(lang === 'hi' ? 'en' : 'hi')}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-[#784822]/25 bg-white py-3 text-sm font-bold min-h-[46px]"
              >
                <Languages className="w-4 h-4 text-[#C4512C]" />
                {lang === 'hi' ? 'English' : 'हिन्दी'}
              </button>
              <button
                type="button"
                onClick={() => setLargeText(!largeText)}
                aria-pressed={largeText}
                className={`flex-1 inline-flex items-center justify-center gap-2 rounded-xl border py-3 text-sm font-bold min-h-[46px] ${
                  largeText
                    ? 'border-[#C4512C] bg-[#C4512C] text-white'
                    : 'border-[#784822]/25 bg-white text-[#23170F]'
                }`}
              >
                <TypeIcon className="w-4 h-4" />
                {lang === 'hi' ? 'बड़ा अक्षर' : 'Large Text'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
