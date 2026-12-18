import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRuleEngineInputsFromSigns,
  extractCheckSignsOffline,
  filterToFixedSignKeys,
  interpretFreeformAnswerOffline,
  validateCheckExtractionJson,
} from './checkAiValidator';
import {evaluateTriage} from './triageEngine';

test('validateCheckExtractionJson accepts valid fixed-list JSON and rejects unexpected sign keys', () => {
  const valid = validateCheckExtractionJson(
    JSON.stringify({
      signs: {
        breathing_trouble: 'no',
        cannot_drink: 'unsure',
        fever_days: 2,
      },
    }),
  );
  assert.equal(valid.valid, true);
  if (valid.valid) {
    assert.equal(valid.data.signs.breathing_trouble, 'no');
    assert.equal(valid.data.signs.cannot_drink, 'unsure');
    assert.equal(valid.data.signs.fever_days, 2);
  }

  const extraKey = validateCheckExtractionJson({
    signs: {
      breathing_trouble: 'yes',
      malaria_risk: 'yes',
    },
  });
  assert.equal(extraKey.valid, false);

  const sanitized = filterToFixedSignKeys({
    signs: {
      breathing_trouble: 'yes',
      malaria_risk: 'yes',
      fever_days: null,
    },
  });
  assert.ok(sanitized);
  assert.equal('malaria_risk' in sanitized.signs, false);
  assert.equal(sanitized.signs.breathing_trouble, 'yes');
});

test('extractCheckSignsOffline detects present, absent, vague ("thoda thoda" / "pata nahi"), and fever days', () => {
  const extracted = extractCheckSignsOffline(
    '2 din se bukhar hai, saans theek hai, par paani thoda thoda pi raha hai',
  );
  assert.equal(extracted.signs.fever_days, 2);
  assert.equal(extracted.signs.breathing_trouble, 'no');
  assert.equal(extracted.signs.cannot_drink, 'unsure');

  const vagueFits = extractCheckSignsOffline('jhatke ka pata nahi');
  assert.equal(vagueFits.signs.fits, 'unsure');

  assert.equal(interpretFreeformAnswerOffline('thoda thoda'), 'unsure');
  assert.equal(interpretFreeformAnswerOffline('pata nahi'), 'unsure');
  assert.equal(interpretFreeformAnswerOffline('haan'), 'yes');
  assert.equal(interpretFreeformAnswerOffline('nahi'), 'no');
});

test('buildRuleEngineInputsFromSigns skips answered questions and escalates unsure answers in rule engine', () => {
  const mapped = buildRuleEngineInputsFromSigns({
    signs: {
      breathing_trouble: 'no',
      cannot_drink: 'unsure',
      fever_days: 2,
    },
  });

  assert.equal(mapped.answeredQuestionIds.has('breathing_trouble'), true);
  assert.equal(mapped.answeredQuestionIds.has('unable_to_drink'), true);
  assert.equal(mapped.answeredQuestionIds.has('has_fever'), true);
  assert.equal(mapped.answeredQuestionIds.has('duration_days'), true);
  assert.equal(mapped.answeredQuestionIds.has('heavy_bleeding'), false);

  assert.equal(mapped.prefilledAnswers['unable_to_drink'], 'unknown');

  const triage = evaluateTriage({
    patientGroup: 'child_under_5',
    selectedSymptomIds: [],
    extractedDangerSigns: mapped.positiveSigns,
    answers: {
      ...mapped.prefilledAnswers,
      heavy_bleeding: 'no',
      fits_unconscious: 'no',
      injury_or_burn: 'no',
    },
  });

  // Child with 2-day fever (AMBER) + unsure unable_to_drink -> escalated upward to RED
  assert.equal(triage.level, 'RED');
  assert.equal(triage.escalatedDueToUncertainty, true);
});
