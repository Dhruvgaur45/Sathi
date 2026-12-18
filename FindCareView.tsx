import {useState} from 'react';
import {
  Ambulance,
  Clock,
  List,
  Map as MapIcon,
  MapPin,
  PhoneCall,
  Sparkles,
} from 'lucide-react';
import {SAMPLE_FACILITIES, TRANSPORT_TIPS} from '../data/sampleData';
import type {Facility, FacilityLevel, Language} from '../lib/types';
import {
  getCareNavigationGuidance,
  type SafeAiTextResult,
} from '../services/geminiService';
import {AiBadge} from './AiBadge';

interface FindCareViewProps {
  lang: Language;
}

const LEVELS: Array<{id: 'ALL' | FacilityLevel; hi: string; en: string}> = [
  {id: 'ALL', hi: 'सभी', en: 'All'},
  {id: 'ASHA', hi: 'आशा', en: 'ASHA'},
  {id: 'Sub-Centre', hi: 'उप-केंद्र', en: 'Sub-Centre'},
  {id: 'PHC', hi: 'PHC', en: 'PHC'},
  {id: 'CHC', hi: 'CHC', en: 'CHC'},
  {id: 'Hospital', hi: 'अस्पताल', en: 'Hospital'},
];

export function FindCareView({lang}: FindCareViewProps) {
  const [filterLevel, setFilterLevel] = useState<'ALL' | FacilityLevel>('ALL');
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [selectedFacility, setSelectedFacility] = useState<Facility>(
    SAMPLE_FACILITIES[0],
  );
  const [aiTip, setAiTip] = useState<SafeAiTextResult | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const handleGetPrepTip = async () => {
    setAiLoading(true);
    const fallbackText =
      lang === 'hi'
        ? `${selectedFacility.level} केंद्र जाते समय परिवार का कोई सदस्य साथ रखें, पहचान पत्र व पिछली पर्ची ले जाएँ, और साँस या बेहोशी जैसे खतरे के संकेत दिखें तो तुरंत 108 पर कॉल करें।`
        : `When visiting the ${selectedFacility.level}, go with a family member, carry ID or prior health slips, and call 108 immediately if urgent warning signs appear.`;

    const res = await getCareNavigationGuidance({
      topic: `Preparing to visit a ${selectedFacility.level} health facility`,
      context: `Facility level: ${selectedFacility.level}. Approx travel time: ${selectedFacility.travelMins} mins. Hours: ${selectedFacility.hoursEn}.`,
      language: lang,
      fallbackText,
    });
    setAiTip(res);
    setAiLoading(false);
  };

  const filtered =
    filterLevel === 'ALL'
      ? SAMPLE_FACILITIES
      : SAMPLE_FACILITIES.filter((f) => f.level === filterLevel);

  const levelBadgeColor = (level: FacilityLevel) => {
    switch (level) {
      case 'ASHA':
        return 'bg-[#F2B705]/25 text-[#23170F]';
      case 'Sub-Centre':
        return 'bg-[#2B7A4B]/15 text-[#1E5B37]';
      case 'PHC':
        return 'bg-[#C4512C]/15 text-[#7C2D12]';
      case 'CHC':
        return 'bg-[#1D4ED8]/10 text-[#1E3A8A]';
      case 'Hospital':
        return 'bg-[#B91C1C]/15 text-[#991B1B]';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + View Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#23170F]">
            {lang === 'hi' ? 'नज़दीकी स्वास्थ्य केंद्र खोजें' : 'Find Care Nearby'}
          </h1>
          <p className="text-sm text-[#5C4738]">
            {lang === 'hi'
              ? 'नमूना गाँव डेटा: दूरी, खुलने का समय और सीधे कॉल करने का बटन।'
              : 'Sample village directory: distances, hours, and one-tap calling.'}
          </p>
        </div>

        <div className="inline-flex items-center rounded-xl border border-[#784822]/20 bg-white p-1 self-start">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-bold min-h-[40px] whitespace-nowrap ${
              viewMode === 'list'
                ? 'bg-[#C4512C] text-white'
                : 'text-[#5C4738] hover:text-[#23170F]'
            }`}
          >
            <List className="w-4 h-4" />
            {lang === 'hi' ? 'सूची' : 'List'}
          </button>
          <button
            type="button"
            onClick={() => setViewMode('map')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-bold min-h-[40px] whitespace-nowrap ${
              viewMode === 'map'
                ? 'bg-[#C4512C] text-white'
                : 'text-[#5C4738] hover:text-[#23170F]'
            }`}
          >
            <MapIcon className="w-4 h-4" />
            {lang === 'hi' ? 'गाँव नक्शा' : 'Map View'}
          </button>
        </div>
      </div>

      {/* Filter by Level */}
      <div className="flex flex-wrap gap-2">
        {LEVELS.map((lv) => (
          <button
            key={lv.id}
            type="button"
            onClick={() => setFilterLevel(lv.id)}
            className={`rounded-xl border px-3.5 py-2 text-sm font-bold min-h-[44px] whitespace-nowrap transition-colors ${
              filterLevel === lv.id
                ? 'border-[#23170F] bg-[#23170F] text-white'
                : 'border-[#784822]/20 bg-white text-[#23170F] hover:bg-[#F3EAD8]'
            }`}
          >
            {lang === 'hi' ? lv.hi : lv.en}
          </button>
        ))}
      </div>

      {/* Map-style View */}
      {viewMode === 'map' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-7 rounded-3xl border border-[#784822]/20 bg-[#F3EAD8] p-4 relative overflow-hidden">
            <p className="text-xs font-bold text-[#5C4738] mb-2">
              {lang === 'hi'
                ? 'गाँव से ज़िला अस्पताल मार्ग (किसी केंद्र पर टैप करें)'
                : 'Village to Hospital Route (tap a pin)'}
            </p>
            <svg
              viewBox="0 0 100 90"
              className="w-full h-64 sm:h-80 rounded-2xl bg-[#FBF7EE] border border-[#784822]/15"
              role="img"
              aria-label={lang === 'hi' ? 'गाँव स्वास्थ्य मार्ग नक्शा' : 'Village care route map'}
            >
              {/* Winding road */}
              <path
                d="M 8 72 Q 24 72 28 64 T 48 42 T 68 56 T 82 36 T 92 72"
                fill="none"
                stroke="#C4512C"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray="3 2"
              />
              {/* Home origin */}
              <circle cx="10" cy="72" r="4" fill="#F2B705" stroke="#23170F" strokeWidth="1" />
              <text x="10" y="83" textAnchor="middle" fontSize="4.2" fontWeight="bold" fill="#23170F">
                {lang === 'hi' ? 'घर' : 'Home'}
              </text>

              {filtered.map((fac) => {
                const isSelected = selectedFacility.id === fac.id;
                return (
                  <g
                    key={fac.id}
                    onClick={() => setSelectedFacility(fac)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={fac.mapX}
                      cy={fac.mapY}
                      r={isSelected ? 5.5 : 4.2}
                      fill={fac.level === 'Hospital' ? '#B91C1C' : '#2B7A4B'}
                      stroke="#FFFFFF"
                      strokeWidth="1.2"
                    />
                    <text
                      x={fac.mapX}
                      y={fac.mapY - 7}
                      textAnchor="middle"
                      fontSize="3.8"
                      fontWeight="bold"
                      fill="#23170F"
                    >
                      {fac.level}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="lg:col-span-5 rounded-3xl border border-[#784822]/20 bg-white p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <span
                className={`inline-block rounded-lg px-2.5 py-1 text-xs font-bold ${levelBadgeColor(selectedFacility.level)}`}
              >
                {selectedFacility.level}
              </span>
              <h2 className="text-xl font-extrabold text-[#23170F]">
                {lang === 'hi' ? selectedFacility.nameHi : selectedFacility.nameEn}
              </h2>
              <p className="text-sm text-[#5C4738]">
                {lang === 'hi'
                  ? selectedFacility.servicesHi
                  : selectedFacility.servicesEn}
              </p>
              <div className="space-y-1.5 text-sm font-semibold text-[#23170F]">
                <p className="flex items-center gap-2 font-mono-tabular">
                  <MapPin className="w-4 h-4 text-[#C4512C]" />
                  {selectedFacility.distanceKm} km · ~{selectedFacility.travelMins}{' '}
                  {lang === 'hi' ? 'मिनट' : 'mins'}
                </p>
                <p className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#2B7A4B]" />
                  {lang === 'hi' ? selectedFacility.hoursHi : selectedFacility.hoursEn}
                </p>
              </div>
            </div>

            <a
              href={`tel:${selectedFacility.phone.replace(/\s+/g, '')}`}
              className="flex items-center justify-center gap-2 rounded-2xl bg-[#2B7A4B] hover:bg-[#1E5B37] text-white font-bold py-3.5 px-5 min-h-[50px]"
            >
              <PhoneCall className="w-5 h-5" />
              {lang === 'hi' ? 'कॉल करें' : 'Call'} ({selectedFacility.phone})
            </a>
          </div>
        </div>
      )}

      {/* List View */}
      {viewMode === 'list' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((fac) => (
            <article
              key={fac.id}
              className="rounded-2xl border border-[#784822]/20 bg-white p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs font-bold">
                  <span className={`rounded-lg px-2.5 py-1 ${levelBadgeColor(fac.level)}`}>
                    {fac.level}
                  </span>
                  <span className="font-mono-tabular text-[#5C4738]">
                    {fac.distanceKm} km · ~{fac.travelMins}{' '}
                    {lang === 'hi' ? 'मिनट' : 'min'}
                  </span>
                </div>

                <h2 className="text-lg font-extrabold text-[#23170F]">
                  {lang === 'hi' ? fac.nameHi : fac.nameEn}
                </h2>
                <p className="text-sm text-[#5C4738]">
                  {lang === 'hi' ? fac.servicesHi : fac.servicesEn}
                </p>
                <p className="text-xs font-semibold text-[#2B7A4B] flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  {lang === 'hi' ? fac.hoursHi : fac.hoursEn}
                </p>
              </div>

              <a
                href={`tel:${fac.phone.replace(/\s+/g, '')}`}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#C4512C] hover:bg-[#A83E1D] text-white font-bold py-3 px-4 text-sm min-h-[46px]"
              >
                <PhoneCall className="w-4 h-4" />
                {lang === 'hi' ? 'एक टैप में कॉल करें' : 'One-Tap Call'} ·{' '}
                <span className="font-mono-tabular">{fac.phone}</span>
              </a>
            </article>
          ))}
        </div>
      )}

      {/* AI Visit Prep Tip Card */}
      <section className="rounded-3xl border border-[#784822]/20 bg-white p-5 sm:p-6 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-[#23170F]">
              {lang === 'hi'
                ? `${selectedFacility.level} जाने की तैयारी सुझाव`
                : `Visit Prep Tip (${selectedFacility.level})`}
            </h2>
            <p className="text-xs text-[#5C4738]">
              {lang === 'hi'
                ? 'कोई व्यक्तिगत नाम या गाँव साझा नहीं होता।'
                : 'No names, phone numbers, or village names are sent.'}
            </p>
          </div>
          <button
            type="button"
            disabled={aiLoading}
            onClick={handleGetPrepTip}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#F2B705] hover:bg-[#D99B00] text-[#23170F] font-bold px-4 py-2.5 text-sm min-h-[44px] self-start sm:self-auto disabled:opacity-60"
          >
            <Sparkles className="w-4 h-4" />
            {lang === 'hi' ? 'AI से तैयारी सुझाव लें' : 'Get AI Visit Tip'}
          </button>
        </div>

        {(aiLoading || aiTip) && (
          <div className="rounded-2xl border border-[#784822]/15 bg-[#FBF7EE] p-4 space-y-1.5">
            <AiBadge
              lang={lang}
              isLoading={aiLoading}
              isAiGenerated={aiTip?.isAiGenerated}
              usedFallback={aiTip?.usedFallback}
            />
            {aiTip && (
              <p className="text-sm text-[#23170F] leading-relaxed">
                {aiTip.text}
              </p>
            )}
          </div>
        )}
      </section>

      {/* Transport Help Card */}
      <section className="rounded-3xl border border-[#D99B00]/40 bg-[#FFF8DC] p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F2B705] text-[#23170F] shrink-0">
            <Ambulance className="w-6 h-6" />
          </span>
          <div>
            <h2 className="text-lg font-extrabold text-[#23170F]">
              {lang === 'hi' ? 'वाहन और यात्रा मदद (Transport Help)' : 'Transport Help'}
            </h2>
            <p className="text-xs text-[#5C3D00]">
              {lang === 'hi'
                ? 'केंद्र तक समय पर पहुँचने के लिए व्यावहारिक सुझाव'
                : 'Practical ways to arrange a vehicle and reach care faster'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {TRANSPORT_TIPS[lang].map((tip) => (
            <div
              key={tip.title}
              className="rounded-2xl border border-[#784822]/15 bg-white p-4 space-y-1.5"
            >
              <h3 className="text-sm font-extrabold text-[#23170F]">
                {tip.title}
              </h3>
              <p className="text-xs sm:text-sm text-[#5C4738] leading-relaxed">
                {tip.body}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
