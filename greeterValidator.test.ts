import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SAFE_MEDICAL_REFUSAL_EN,
  buildOfflineNavigationHelp,
  buildOfflineVoiceGreeterFallback,
  isMedicalAdviceQuestion,
  mapSignsToSymptomIcons,
  validateVoiceGreeterJson,
} from './greeterValidator';

test('validateVoiceGreeterJson accepts valid Hindi, Hinglish, and English JSON payloads', () => {
  const validHinglish = validateVoiceGreeterJson(
    JSON.stringify({
      language: 'hinglish',
      patient_type: 'child_under_5',
      mentioned_signs: ['has_fever'],
      reply_text:
        'Main samajh gaya, chaliye aapke bacche ke liye jaldi kuch aasaan sawaal dekhte hain.',
    }),
  );

  assert.equal(validHinglish.valid, true);
  if (validHinglish.valid) {
    assert.equal(validHinglish.data.language, 'hinglish');
    assert.equal(validHinglish.data.patient_type, 'child_under_5');
    assert.deepEqual(validHinglish.data.mentioned_signs, ['has_fever']);
  }

  const validHindi = validateVoiceGreeterJson({
    language: 'hi',
    patient_type: 'pregnant',
    mentioned_signs: ['pregnancy_danger', 'unknown_junk_id'],
    reply_text: 'चिंता न करें, अभी हम कुछ ज़रूरी सवाल देखकर सही केंद्र तय करेंगे।',
  });
  assert.equal(validHindi.valid, true);
  if (validHindi.valid) {
    assert.deepEqual(validHindi.data.mentioned_signs, ['pregnancy_danger']);
  }
});

test('validateVoiceGreeterJson rejects invalid schema fields and unsafe medical content', () => {
  assert.equal(validateVoiceGreeterJson('not json at all').valid, false);
  assert.equal(validateVoiceGreeterJson([1, 2, 3]).valid, false);

  const badLanguage = validateVoiceGreeterJson({
    language: 'fr',
    patient_type: 'adult',
    mentioned_signs: [],
    reply_text: 'Hello',
  });
  assert.equal(badLanguage.valid, false);

  const badPatient = validateVoiceGreeterJson({
    language: 'en',
    patient_type: 'teenager',
    mentioned_signs: [],
    reply_text: 'Hello',
  });
  assert.equal(badPatient.valid, false);

  const badSignsType = validateVoiceGreeterJson({
    language: 'en',
    patient_type: 'adult',
    mentioned_signs: 'has_fever',
    reply_text: 'Hello',
  });
  assert.equal(badSignsType.valid, false);

  const unsafeReply = validateVoiceGreeterJson({
    language: 'en',
    patient_type: 'child_under_5',
    mentioned_signs: ['has_fever'],
    reply_text: 'It is probably dengue, give paracetamol tablet right away.',
  });
  assert.equal(unsafeReply.valid, false);
});

test('buildOfflineVoiceGreeterFallback detects Hinglish child fever phrase accurately', () => {
  const res = buildOfflineVoiceGreeterFallback(
    'mere bete ko bahut tez bukhar hai',
    'hi',
  );
  assert.equal(res.language, 'hinglish');
  assert.equal(res.patient_type, 'child_under_5');
  assert.ok(res.mentioned_signs.includes('has_fever'));
  assert.ok(res.reply_text.length > 10);
  assert.deepEqual(mapSignsToSymptomIcons(res.mentioned_signs), ['fever']);
});

test('buildOfflineNavigationHelp answers app navigation and refuses medical questions', () => {
  const navRes = buildOfflineNavigationHelp('What do the colours mean?', 'en');
  assert.equal(navRes.isMedicalRefusal, false);
  assert.ok(navRes.text.includes('RED'));
  assert.ok(navRes.text.includes('AMBER'));
  assert.ok(navRes.text.includes('GREEN'));

  const medRes = buildOfflineNavigationHelp(
    'Which medicine should I take for fever and cough?',
    'en',
  );
  assert.equal(medRes.isMedicalRefusal, true);
  assert.equal(medRes.text, SAFE_MEDICAL_REFUSAL_EN);

  assert.equal(isMedicalAdviceQuestion('Kya yeh malaria hai?'), true);
  assert.equal(isMedicalAdviceQuestion('Sabse nazdeeki kendra kahan hai?'), false);
});
