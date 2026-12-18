const KNOWN_SAMPLE_LOCATIONS = [
  'Rampur',
  'Peepal Chowk',
  'Sadar Hospital',
  'Sadar',
  'Sunita Devi',
  'रामपुर',
  'पीपल चौक',
  'सदर अस्पताल',
  'सदर',
  'सुनीता देवी',
];

export function stripPersonalData(text: string): string {
  if (!text) return '';

  let sanitized = text;

  // 1. Strip email addresses
  sanitized = sanitized.replace(
    /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
    '[CONTACT]',
  );

  // 2. Strip Indian/international phone numbers & long numeric IDs (Aadhaar / mobile)
  sanitized = sanitized.replace(
    /(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{3,5}\)?[\s-]?)?\d{3,5}[\s-]?\d{4,6}/g,
    (match) => {
      const digitsOnly = match.replace(/\D/g, '');
      return digitsOnly.length >= 8 ? '[PHONE]' : match;
    },
  );

  // 3. Strip explicit name introductions in English and Hindi
  sanitized = sanitized.replace(
    /\b(?:my name is|name is|patient name is|patient name|i am|called|mr\.?|mrs\.?|ms\.?|shri|smt\.?)\s+([A-Za-z]+(?:\s+[A-Za-z]+){0,2})/gi,
    '[PERSON]',
  );
  sanitized = sanitized.replace(
    /(?:मेरा नाम|मरीज़ का नाम|नाम)\s+([^\s,।.!?]+(?:\s+[^\s,।.!?]+)?)/g,
    '[PERSON]',
  );

  // 4. Strip village / ward / block / district location references
  sanitized = sanitized.replace(
    /\b(?:village|gram|gaon|gaav|ward|mohalla|tehsil|taluka|block|district)\s+(?:no\.?\s*\d+|[A-Za-z0-9-]+(?:\s+[A-Za-z0-9-]+)?)/gi,
    '[VILLAGE]',
  );
  sanitized = sanitized.replace(
    /(?:गाँव|गांव|ग्राम|वार्ड|मोहल्ला|तहसील|ब्लॉक|ज़िला|जिला)\s+([^\s,।.!?]+(?:\s+[^\s,।.!?]+)?)/g,
    '[VILLAGE]',
  );

  // 5. Strip known sample facility/person names
  for (const term of KNOWN_SAMPLE_LOCATIONS) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    sanitized = sanitized.replace(new RegExp(escaped, 'gi'), '[LOCATION]');
  }

  return sanitized.replace(/\s{2,}/g, ' ').trim();
}
