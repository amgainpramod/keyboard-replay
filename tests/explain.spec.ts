import { test, expect } from '@playwright/test';
import { explainFailure, parseFailureEvidence } from '../src/explain';

const firstStep = { key: 'Tab', expected: 'button "Settings"', actual: 'button "Settings"', matched: true };
const failure = { key: 'Escape', expected: 'button "Settings"', actual: 'No focused control', matched: false };
const failedReport = { version: 1, passed: false, steps: [firstStep, failure], failure };

test('extracts only the browser evidence from a failed report', () => {
  const report = { ...failedReport, url: 'https://example.test/private', extra: 'not replay evidence' };
  expect(parseFailureEvidence(`\uFEFF${JSON.stringify(report)}`)).toEqual({
    stepNumber: 2,
    precedingSteps: [firstStep],
    failure,
  });
});

test('recognises passing reports and rejects inconsistent failure evidence', () => {
  expect(parseFailureEvidence(JSON.stringify({ version: 1, passed: true, steps: [firstStep], failure: null }))).toBeNull();
  expect(() => parseFailureEvidence(JSON.stringify({ ...failedReport, steps: [failure, firstStep] }))).toThrow('first failed step');
});

for (const { provider, endpoint, model } of [
  { provider: 'openai', endpoint: 'https://api.openai.com/v1/responses', model: 'gpt-5-mini' },
  { provider: 'groq', endpoint: 'https://api.groq.com/openai/v1/responses', model: 'openai/gpt-oss-20b' },
] as const) {
  test(`asks ${provider} for a structured explanation of the observed failure`, async () => {
    const evidence = parseFailureEvidence(JSON.stringify(failedReport));
    if (!evidence) throw new Error('Expected a failed replay.');
    const answer = {
      summary: 'Escape closed the dialog without returning focus to Settings.',
      whereToLook: 'Check how the dialog restores focus when it closes.',
      suggestedFix: 'If focus is being cleared on close, restore it to Settings.',
      suggestedCode: 'triggerRef.current?.focus();',
      suggestedAssertion: 'After pressing Escape, assert that the Settings button has focus.',
    };
    const request: typeof fetch = async (url, options) => {
      expect(url).toBe(endpoint);
      expect(options?.method).toBe('POST');
      expect(new Headers(options?.headers).get('authorization')).toBe('Bearer test-key');
      const body = JSON.parse(String(options?.body));
      expect(body.model).toBe(model);
      if (provider === 'openai') expect(body.store).toBe(false);
      else expect(body).not.toHaveProperty('store');
      expect(JSON.parse(body.input)).toEqual(evidence);
      expect(body.text.format).toMatchObject({ type: 'json_schema', strict: true });
      return Response.json({
        status: 'completed',
        output: [{ type: 'reasoning' }, { type: 'message', content: [{ type: 'output_text', text: JSON.stringify(answer) }] }],
      });
    };
    await expect(explainFailure(evidence, { provider, apiKey: 'test-key', model, request })).resolves.toEqual(answer);
  });
}
