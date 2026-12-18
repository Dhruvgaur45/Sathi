import test from 'node:test';
import assert from 'node:assert/strict';
import {stripPersonalData} from './piiSanitizer';
import {containsBlockedMedicalTerms, sanitizeGuidanceText} from './safetyFilter';

test('PII sanitizer strips names, phone numbers, and village names', () => {
  const raw =
    'My name is Ramesh Kumar, phone +91 98765 43210 from village Rampur and ward 4.';
  const clean = stripPersonalData(raw);
  assert.equal(clean.includes('Ramesh'), false);
  assert.equal(clean.includes('98765'), false);
  assert.equal(clean.includes('Rampur'), false);
  assert.ok(clean.includes('[PERSON]'));
  assert.ok(clean.includes('[PHONE]'));
  assert.ok(clean.includes('[VILLAGE]') || clean.includes('[LOCATION]'));
});

test('PII sanitizer strips Hindi names and village names', () => {
  const raw = 'मेरा नाम सुनीता देवी है, गाँव रामपुर से, नंबर 9800010101';
  const clean = stripPersonalData(raw);
  assert.equal(clean.includes('सुनीता'), false);
  assert.equal(clean.includes('रामपुर'), false);
  assert.equal(clean.includes('9800010101'), false);
});

test('Safety filter blocks diagnostic phrases like "you have" and "it is probably"', () => {
  assert.equal(
    containsBlockedMedicalTerms('Based on this, you have a mild throat issue.').blocked,
    true,
  );
  assert.equal(
    containsBlockedMedicalTerms('It is probably seasonal flu.').blocked,
    true,
  );
  assert.equal(
    containsBlockedMedicalTerms('Take 2 tablets with warm water.').blocked,
    true,
  );

  const fallback = 'Please visit the Sub-Centre today. This is not a diagnosis.';
  const result = sanitizeGuidanceText(
    'It is probably an infection, take 500mg paracetamol.',
    fallback,
  );
  assert.equal(result.wasFiltered, true);
  assert.equal(result.text, fallback);
});
