import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GEMINI_MODEL,
  SAATHI_SYSTEM_INSTRUCTION,
  askNavigationHelpWithSaathi,
  explainTriageResultWithSaathi,
  extractCheckSignsWithSaathi,
  extractDangerSignsWithSaathi,
  getCareNavigationGuidance,
  greetFamilyWithSaathi,
  interpretCheckAnswerWithSaathi,
  rewriteCheckQuestionsWithSaathi,
} from './geminiService';
import {SAFE_MEDICAL_REFUSAL_EN} from '../lib/greeterValidator';
import type {TriageResult} from '../lib/types';

test('geminiService enforces fast Gemini Flash model and exact system instruction', () => {
  assert.equal(GEMINI_MODEL, 'gemini-4-hydrogen');
  assert.ok(
    SAATHI_SYSTEM_INSTRUCTION.includes(
      'You are Saathi, a care-navigation guide for rural Indian families.',
    ),
  );
  assert.ok(
    SAATHI_SYSTEM_INSTRUCTION.includes(
      "If asked for medical advice, say: 'I can't say what the illness is, but I can help you reach the right health worker.'",
    ),
  );
  assert.ok(
    SAATHI_SYSTEM_INSTRUCTION.includes(
      'If any emergency sign appears, say: Go now, call 108.',
    ),
  );
});

test('getCareNavigationGuidance strips personal data before network call and filters unsafe replies', async () => {
  const originalFetch = globalThis.fetch;
  let capturedBody: Record<string, string> | undefined;

  globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    capturedBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, string>;
    return new Response(
      JSON.stringify({
        text: 'It is probably viral fever and you have a throat infection. Take 500mg paracetamol.',
        isAiGenerated: true,
        wasFiltered: false,
      }),
      {status: 200, headers: {'Content-Type': 'application/json'}},
    );
  }) as typeof fetch;

  try {
    const res = await getCareNavigationGuidance({
      topic: 'Where should I go?',
      context:
        'My name is Sunita Devi from village Rampur, phone 9876543210. Breathing trouble since morning.',
      language: 'en',
      fallbackText: "I can't say what the illness is, but please visit the PHC today.",
    });

    if (!capturedBody) {
      assert.fail('Expected fetch to be called with sanitized payload');
    }
    assert.equal(capturedBody.context.includes('Sunita Devi'), false);
    assert.equal(capturedBody.context.includes('Rampur'), false);
    assert.equal(capturedBody.context.includes('9876543210'), false);

    assert.equal(res.wasFiltered, true);
    assert.equal(res.usedFallback, true);
    assert.equal(res.isAiGenerated, false);
    assert.equal(
      res.text,
      "I can't say what the illness is, but please visit the PHC today.",
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('extractDangerSignsWithSaathi retries and falls back gracefully on server failure', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;

  globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    calls += 1;
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, string>;
    assert.equal(body.text.includes('9811122233'), false);
    return new Response(JSON.stringify({error: 'UPSTREAM_ERROR'}), {status: 502});
  }) as typeof fetch;

  try {
    const res = await extractDangerSignsWithSaathi({
      text: 'My name is Raju from village Peepal Chowk, phone 9811122233, having heavy bleeding and difficulty breathing.',
      patientGroup: 'adult',
      language: 'en',
    });

    assert.equal(calls, 2);
    assert.equal(res.usedFallback, true);
    assert.equal(res.isAiGenerated, false);
    assert.ok(res.detectedSigns.includes('heavy_bleeding'));
    assert.ok(res.detectedSigns.includes('breathing_trouble'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('explainTriageResultWithSaathi returns deterministic fallback when network fails', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => {
    throw new Error('Network unreachable');
  }) as typeof fetch;

  const sampleResult: TriageResult = {
    level: 'RED',
    labelHi: 'तुरंत अस्पताल जाएँ (RED)',
    labelEn: 'RED · Go now',
    reasonEn: 'Breathing trouble or emergency sign detected.',
    reasonHi: 'साँस लेने में तकलीफ या आपातकालीन संकेत मिला है।',
    workerEn: '108 Ambulance & PHC / Hospital Emergency',
    workerHi: '108 एम्बुलेंस और नज़दीकी PHC / अस्पताल',
    actionEn: 'Go now, call 108.',
    actionHi: 'अभी जाएँ, 108 पर कॉल करें।',
    disclaimerHi: 'यह कोई मेडिकल निदान नहीं है।',
    disclaimerEn: 'This is not a diagnosis.',
    escalatedDueToUncertainty: false,
    flaggedForAsha: false,
    triggeredReasons: ['breathing_trouble'],
  };

  try {
    const res = await explainTriageResultWithSaathi({
      result: sampleResult,
      patientGroup: 'child_under_5',
      language: 'en',
    });

    assert.equal(res.usedFallback, true);
    assert.equal(res.isAiGenerated, false);
    assert.ok(res.text.includes('Go now, call 108.'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('greetFamilyWithSaathi validates Gemini JSON and falls back if schema or safety fails', async () => {
  const originalFetch = globalThis.fetch;

  // 1. Valid Hinglish JSON response from Gemini
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        language: 'hinglish',
        patient_type: 'child_under_5',
        mentioned_signs: ['has_fever'],
        reply_text:
          'Main samajh gaya, aapke bacche ke liye abhi kuch aasaan sawaal poochhte hain.',
      }),
      {status: 200, headers: {'Content-Type': 'application/json'}},
    )) as typeof fetch;

  try {
    const validRes = await greetFamilyWithSaathi({
      text: 'mere bete ko bahut tez bukhar hai',
      uiLanguage: 'hi',
    });
    assert.equal(validRes.isAiGenerated, true);
    assert.equal(validRes.validationFailed, false);
    assert.equal(validRes.language, 'hinglish');
    assert.equal(validRes.patient_type, 'child_under_5');
    assert.deepEqual(validRes.mentioned_signs, ['has_fever']);

    // 2. Invalid/unsafe JSON (contains diagnosis/medicine or invalid patient_type) -> rejected & replaced by safe validated fallback
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          language: 'hinglish',
          patient_type: 'invalid_group',
          mentioned_signs: ['has_fever'],
          reply_text: 'Give paracetamol 500mg for viral fever.',
        }),
        {status: 200, headers: {'Content-Type': 'application/json'}},
      )) as typeof fetch;

    const rejectedRes = await greetFamilyWithSaathi({
      text: 'mere bete ko bahut tez bukhar hai',
      uiLanguage: 'hi',
    });
    assert.equal(rejectedRes.isAiGenerated, false);
    assert.equal(rejectedRes.usedFallback, true);
    assert.equal(rejectedRes.validationFailed, true);
    assert.equal(rejectedRes.patient_type, 'child_under_5');
    assert.ok(rejectedRes.mentioned_signs.includes('has_fever'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('askNavigationHelpWithSaathi enforces safe refusal line on medical questions and answers navigation', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        text: 'Open Find Care tab to see the nearest PHC and 108 call button.',
        isMedicalRefusal: false,
        isAiGenerated: true,
        wasFiltered: false,
      }),
      {status: 200, headers: {'Content-Type': 'application/json'}},
    )) as typeof fetch;

  try {
    const navRes = await askNavigationHelpWithSaathi({
      question: 'Where can I find the nearest PHC?',
      language: 'en',
    });
    assert.equal(navRes.isMedicalRefusal, false);
    assert.equal(navRes.isAiGenerated, true);
    assert.ok(navRes.text.includes('Find Care'));

    const medRes = await askNavigationHelpWithSaathi({
      question: 'Which tablet should I give for fever?',
      language: 'en',
    });
    assert.equal(medRes.isMedicalRefusal, true);
    assert.equal(medRes.text, SAFE_MEDICAL_REFUSAL_EN);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('extractCheckSignsWithSaathi validates strict {signs} JSON and rejects extra unknown signs', async () => {
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        signs: {
          breathing_trouble: 'no',
          cannot_drink: 'unsure',
          fever_days: 2,
        },
      }),
      {status: 200, headers: {'Content-Type': 'application/json'}},
    )) as typeof fetch;

  try {
    const validRes = await extractCheckSignsWithSaathi({
      text: '2 din se bukhar hai, saans theek hai, paani thoda thoda pi raha hai',
      patientGroup: 'child_under_5',
      language: 'hi',
    });
    assert.equal(validRes.isAiGenerated, true);
    assert.equal(validRes.validationFailed, false);
    assert.equal(validRes.signs.breathing_trouble, 'no');
    assert.equal(validRes.signs.cannot_drink, 'unsure');
    assert.equal(validRes.signs.fever_days, 2);

    // Extra non-list key from Gemini must fail strict validation and fall back cleanly
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          signs: {
            breathing_trouble: 'no',
            unknown_extra_sign: 'yes',
          },
        }),
        {status: 200, headers: {'Content-Type': 'application/json'}},
      )) as typeof fetch;

    const rejected = await extractCheckSignsWithSaathi({
      text: 'saans theek hai, paani thoda thoda pi raha hai',
      patientGroup: 'child_under_5',
      language: 'hi',
    });
    assert.equal(rejected.validationFailed, true);
    assert.equal(rejected.usedFallback, true);
    assert.equal('unknown_extra_sign' in rejected.signs, false);
    assert.equal(rejected.signs.cannot_drink, 'unsure');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('rewriteCheckQuestionsWithSaathi and interpretCheckAnswerWithSaathi filter unsafe words and map vague answers', async () => {
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (async (url: string | URL | Request) => {
    const urlStr = String(url);
    if (urlStr.includes('rewrite-questions')) {
      return new Response(
        JSON.stringify({
          rewritten: {
            unable_to_drink: 'Is the baby able to feed or drink fluids without throwing up?',
            heavy_bleeding: 'It is probably dengue so take paracetamol — any bleeding?',
          },
        }),
        {status: 200, headers: {'Content-Type': 'application/json'}},
      );
    }
    return new Response(JSON.stringify({answer: 'unsure'}), {
      status: 200,
      headers: {'Content-Type': 'application/json'},
    });
  }) as typeof fetch;

  try {
    const rw = await rewriteCheckQuestionsWithSaathi({
      questions: [
        {
          id: 'unable_to_drink',
          defaultHi: 'क्या पी नहीं पा रहे?',
          defaultEn: 'Unable to drink?',
        },
        {
          id: 'heavy_bleeding',
          defaultHi: 'क्या खून बह रहा है?',
          defaultEn: 'Heavy bleeding?',
        },
      ],
      patientGroup: 'child_under_5',
      language: 'en',
    });
    assert.equal(
      rw.rewritten.unable_to_drink,
      'Is the baby able to feed or drink fluids without throwing up?',
    );
    // Unsafe disease/medicine phrasing must be replaced by safe fallback
    assert.equal(rw.rewritten.heavy_bleeding.includes('paracetamol'), false);
    assert.equal(rw.rewritten.heavy_bleeding.includes('dengue'), false);

    const interp = await interpretCheckAnswerWithSaathi({
      answerText: 'thoda thoda',
      questionText: 'Is the baby able to feed?',
      language: 'hi',
    });
    assert.equal(interp.answer, 'unsure');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
