# Saathi: Not a doctor. A guide to the right door.

**Saathi** is a mobile-first, offline-capable Progressive Web App (PWA) designed to help rural Indian families decide **when** and **where** to seek health care—without ever diagnosing, naming diseases, or suggesting medicines, dosages, or home remedies.

## Architecture & Safety Rules

1. **Deterministic Rule Engine (`src/data/triage-rules.json`, `src/lib/triageEngine.ts`)**:
   - Hard-coded rules decide `RED` (Go now · Call 108), `AMBER` (Go today · Sub-Centre/PHC), or `GREEN` (This week · ASHA/ANM at Village Health Day).
   - **Gemini never decides the triage level.**
   - Any danger sign or `"Don't know"` answer escalates upward automatically and flags the anonymous case for ASHA review.
2. **Gemini Care-Navigation Assistant (`server.ts`, `@google/genai`)**:
   - Server-side only (`gemini-4-hydrogen`) with an embedded safety system instruction.
   - Extracts only danger signs from family speech/text and rephrases the rule-engine output in simple Hindi or English.
3. **Safety Output Filter (`src/lib/safetyFilter.ts`)**:
   - Blocks medicine names, dosages, home remedies, and disease names before any guidance text is shown.
4. **Zero Personal Data**:
   - Only anonymous counts and non-identifying case records (`CASE-XXX`) are stored in `localStorage`.

## Built-In Test Cases

Run the automated unit test suite:

```bash
npx --yes tsx --test src/lib/triageEngine.test.ts src/lib/storage.test.ts
```

Verified scenarios:
- **Test Case 1 (`RED`)**: `"child with fast breathing"` (Patient group: Child under 5, Breathing trouble = Yes) → Returns **RED · Go now** (Call 108 and go to nearest PHC/hospital).
- **Test Case 2 (`GREEN`)**: `"mild cough for 1 day"` (Patient group: Adult, no danger signs, no fever, Duration = 1 day) → Returns **GREEN · This week** (Meet ASHA/ANM at Village Health Day).
- **Test Case 3 (Uncertainty Escalation)**: Mild symptoms + `"Don't know"` on a danger-sign question → Escalates upward to **AMBER** and flags for ASHA review (`Review flagged cases`).
- **Test Case 4 (Safety Filter)**: Output containing medicine names (`paracetamol`, `ibuprofen`, `dolo`), dosages (`500mg`), home remedies (`kadha`), or disease names (`malaria`, `pneumonia`) is blocked and replaced with safe rule-engine guidance.

## Demo Credentials

- **Health Worker Mode (ASHA) PIN**: `1234`
