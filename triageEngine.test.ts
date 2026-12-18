import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateTriage, extractDangerSignsOffline} from './triageEngine';
import {containsBlockedMedicalTerms, sanitizeGuidanceText} from './safetyFilter';

test('Test Case 1: child with fast breathing MUST return RED', () => {
  const result = evaluateTriage({
    patientGroup: 'child_under_5',
    selectedSymptomIds: ['fast_breathing'],
    extractedDangerSigns: extractDangerSignsOffline('child with fast breathing'),
    answers: {
      breathing_trouble: 'yes',
      fits_unconscious: 'no',
      heavy_bleeding: 'no',
      unable_to_drink: 'no',
      injury_or_burn: 'no',
      has_fever: 'no',
      duration_days: '1_day',
    },
  });
  assert.equal(result.level, 'RED');
  assert.equal(result.escalatedDueToUncertainty, false);
});

test('Test Case 2: mild cough for 1 day MUST return GREEN', () => {
  const result = evaluateTriage({
    patientGroup: 'adult',
    selectedSymptomIds: ['mild_cough'],
    extractedDangerSigns: extractDangerSignsOffline('mild cough for 1 day'),
    answers: {
      breathing_trouble: 'no',
      fits_unconscious: 'no',
      heavy_bleeding: 'no',
      unable_to_drink: 'no',
      injury_or_burn: 'no',
      has_fever: 'no',
      duration_days: '1_day',
    },
  });
  assert.equal(result.level, 'GREEN');
  assert.equal(result.escalatedDueToUncertainty, false);
});

test('Test Case 3: any "don\'t know" answer escalates upward and flags for ASHA', () => {
  const result = evaluateTriage({
    patientGroup: 'adult',
    selectedSymptomIds: ['mild_cough'],
    extractedDangerSigns: [],
    answers: {
      breathing_trouble: 'unknown',
      fits_unconscious: 'no',
      heavy_bleeding: 'no',
      unable_to_drink: 'no',
      injury_or_burn: 'no',
      has_fever: 'no',
      duration_days: '1_day',
    },
  });
  assert.equal(result.level, 'AMBER');
  assert.equal(result.escalatedDueToUncertainty, true);
  assert.equal(result.flaggedForAsha, true);
});

test('Test Case 4: AMBER fever + "don\'t know" escalates upward to RED', () => {
  const result = evaluateTriage({
    patientGroup: 'elder',
    selectedSymptomIds: ['fever'],
    extractedDangerSigns: [],
    answers: {
      breathing_trouble: 'unknown',
      fits_unconscious: 'no',
      heavy_bleeding: 'no',
      unable_to_drink: 'no',
      injury_or_burn: 'no',
      has_fever: 'yes',
      duration_days: '2_days',
    },
  });
  assert.equal(result.level, 'RED');
  assert.equal(result.escalatedDueToUncertainty, true);
});

test('Safety filter blocks medicine names, dosages, home remedies, and disease names', () => {
  assert.equal(containsBlockedMedicalTerms('Take paracetamol 500mg twice daily').blocked, true);
  assert.equal(containsBlockedMedicalTerms('This looks like malaria or dengue').blocked, true);
  assert.equal(containsBlockedMedicalTerms('बुखार में काढ़ा या डोलो की गोली दें').blocked, true);

  const filtered = sanitizeGuidanceText(
    'Give ibuprofen syrup and watch for pneumonia.',
    'Please visit the PHC today for a check-up.',
  );
  assert.equal(filtered.wasFiltered, true);
  assert.equal(filtered.text, 'Please visit the PHC today for a check-up.');

  const safe = sanitizeGuidanceText(
    'आज ही उप-स्वास्थ्य केंद्र जाकर ANM दीदी से मिलें।',
    'Fallback',
  );
  assert.equal(safe.wasFiltered, false);
});
