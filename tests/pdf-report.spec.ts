import { mkdir, readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { test, expect } from '@playwright/test';
import { captureReplayEvidence, writeReplayPdf } from '../src/pdf-report';
import { replayKeyboard } from '../src/replay';

test('saves browser evidence for the failing step and preserves an earlier PDF', async ({ page, browser }, testInfo) => {
  await page.setContent('<button>Play</button>');
  const screenshots: (Buffer | null)[] = [];
  const result = await replayKeyboard(page, [
    { key: 'Tab', focus: { role: 'button', name: 'Play' } },
    { key: 'Enter', focus: { role: 'button', name: 'Pause' } },
  ], async () => {
    screenshots.push(await captureReplayEvidence(page));
  });

  expect(result.passed).toBe(false);
  expect(result.failure?.key).toBe('Enter');
  expect(screenshots.map(image => image?.subarray(0, 2).toString('hex'))).toEqual(['ffd8', 'ffd8']);

  const output = testInfo.outputPath('report.pdf');
  await mkdir(dirname(output), { recursive: true });
  const report = { title: 'Player', target: new URL('https://example.test/'), result, images: screenshots };
  await expect(writeReplayPdf(browser, output, report)).resolves.toBe(output);
  const original = await readFile(output);
  expect(original.subarray(0, 5).toString()).toBe('%PDF-');

  const second = testInfo.outputPath('report-2.pdf');
  await expect(writeReplayPdf(browser, output, report)).resolves.toBe(second);
  expect((await readFile(second)).subarray(0, 5).toString()).toBe('%PDF-');
  expect(await readFile(output)).toEqual(original);
});
