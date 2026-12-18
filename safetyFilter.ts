const BLOCKED_TERMS = [
  // Medicines & OTC / prescription drugs
  'paracetamol',
  'acetaminophen',
  'crocin',
  'dolo',
  'calpol',
  'ibuprofen',
  'brufen',
  'combiflam',
  'aspirin',
  'disprin',
  'amoxicillin',
  'azithromycin',
  'ciprofloxacin',
  'metronidazole',
  'cefixime',
  'augmentin',
  'antibiotic',
  'antihistamine',
  'cetirizine',
  'avil',
  'diclofenac',
  'nimesulide',
  'omeprazole',
  'pantoprazole',
  'rantac',
  'ors',
  'electral',
  'cough syrup',
  'benadryl',
  'vicks',
  'chloroquine',
  'artemether',
  'albendazole',
  'ivermectin',
  'steroid',
  'dexamethasone',
  'prednisolone',
  'salbutamol',
  'inhaler',
  'nebulizer',
  'dosage',
  'dose',
  'tablet',
  'tablets',
  'capsule',
  'capsules',
  'pill',
  'pills',
  'syrup',
  'syrups',
  'ointment',
  'drops',
  'injection',
  'injections',
  // Hindi/Hinglish medicine & remedy words
  'dawai',
  'dava',
  'davai',
  'goli',
  'kadha',
  'kaadha',
  'gharelu nuskha',
  'nuskha',
  'churan',
  'bhasma',
  'home remedy',
  'home remedies',
  'herbal',
  'turmeric milk',
  'haldi milk',
  'दवाई',
  'दवा',
  'गोली',
  'काढ़ा',
  'घरेलू उपाय',
  'घरेलू नुस्खा',
  'नुस्खा',
  'पेरासिटामोल',
  'डोलो',
  'एंटीबायोटिक',
  'सिरप',
  'कैप्सूल',
  'खुराक',
  'मिलीग्राम',
  // Disease / diagnosis names that must never appear
  'malaria',
  'dengue',
  'typhoid',
  'pneumonia',
  'tuberculosis',
  'cholera',
  'jaundice',
  'covid',
  'coronavirus',
  'influenza',
  'asthma',
  'diabetes',
  'hypertension',
  'meningitis',
  'sepsis',
  'appendicitis',
  'bronchitis',
  'anemia',
  'anaemia',
  'epilepsy',
  'gastroenteritis',
  'diarrhea',
  'diarrhoea',
  'infection',
  'viral fever',
  'मलेरिया',
  'डेंगू',
  'टाइफाइड',
  'निमोनिया',
  'टीबी',
  'तपेदिक',
  'पीलिया',
  'दमा',
  'मधुमेह',
  'हैजा',
  'कोविड',
  'संक्रमण',
  // Diagnostic phrasing
  'you have',
  'they have',
  'the child has',
  'it is probably',
  'it is likely',
  'probably a',
  'likely a',
  'most likely',
  'sounds like',
  'looks like',
  'could be',
  'might be',
  'diagnosed with',
  'diagnosis is',
  'suffering from',
  'आपको यह है',
  'शायद यह',
  'संभवतः यह',
  'लगता है आपको',
  'बच्चे को यह बीमारी',
];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function containsBlockedMedicalTerms(text: string): {
  blocked: boolean;
  matches: string[];
} {
  if (!text || !text.trim()) {
    return {blocked: false, matches: []};
  }

  const normalized = text.toLowerCase();
  const matches: string[] = [];

  for (const term of BLOCKED_TERMS) {
    const isAscii = /^[a-z0-9\s-]+$/i.test(term);
    if (isAscii) {
      const pattern = new RegExp(`\\b${escapeRegExp(term.toLowerCase())}\\b`, 'i');
      if (pattern.test(normalized)) {
        matches.push(term);
      }
    } else if (normalized.includes(term.toLowerCase())) {
      matches.push(term);
    }
  }

  // Also check explicit dosage patterns like "500mg", "5 ml", "2 tablets"
  if (/\b\d+\s?(mg|ml|mcg|tab|tabs|tablets?|capsules?|pills?|drops?)\b/i.test(normalized)) {
    matches.push('dosage_pattern');
  }

  return {
    blocked: matches.length > 0,
    matches,
  };
}

export function sanitizeGuidanceText(
  candidateText: string,
  safeFallbackText: string,
): {text: string; wasFiltered: boolean} {
  const check = containsBlockedMedicalTerms(candidateText);
  if (check.blocked || !candidateText.trim()) {
    return {
      text: safeFallbackText,
      wasFiltered: check.blocked,
    };
  }

  return {
    text: candidateText.trim(),
    wasFiltered: false,
  };
}
