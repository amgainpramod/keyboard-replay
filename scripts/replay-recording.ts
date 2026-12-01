import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
import { failureEvidence, isExplanationProvider, requestExplanation } from '../src/explain.ts';
import { parseRecording } from '../src/recording.ts';
import { captureReplayEvidence, writeReplayPdf, type PdfFeedback } from '../src/pdf-report.ts';
import { replayKeyboard } from '../src/replay.ts';

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      broken: { type: 'boolean' },
      url: { type: 'string' },
      json: { type: 'boolean' },
      pdf: { type: 'string' },
      explain: { type: 'boolean' },
      provider: { type: 'string' },
    },
  });
  const { broken, url: customUrl, json, pdf, explain, provider } = values;
  const [file] = positionals;
  if (!file || positionals.length !== 1 || customUrl === '' || (broken && customUrl)
    || (pdf !== undefined && !/\.pdf$/i.test(pdf)) || (explain && !pdf)
    || (provider !== undefined && (!explain || !isExplanationProvider(provider)))) {
    throw new Error('Usage: npm run replay -- <recording.json> [--broken | --url <address>] [--json] [--pdf <report.pdf> [--explain [--provider groq|openai]]]');
  }

  const steps = parseRecording(await readFile(file, 'utf8'));
  const pageUrl = customUrl
    ? new URL(customUrl)
    : new URL('../demo/settings.html', import.meta.url);
  if (broken) pageUrl.searchParams.set('broken', '');

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(pageUrl.href);

    if (!customUrl) await page.locator('#journey-start').focus();
    const images: (Buffer | null)[] = [];
    const result = await replayKeyboard(page, steps, pdf ? async () => {
      images.push(await captureReplayEvidence(page));
    } : undefined);

    if (pdf) {
      const title = await page.title();
      let feedback: PdfFeedback | undefined;
      if (explain && result.failure) {
        try {
          feedback = await requestExplanation(failureEvidence(result.steps, result.failure), provider);
        } catch (error) {
          feedback = { unavailable: (error instanceof Error ? error.message : String(error)).slice(0, 220) };
          console.error(`AI feedback unavailable. ${feedback.unavailable}`);
        }
      }
      const saved = await writeReplayPdf(browser, pdf, {
        title, target: pageUrl, result, images, feedback,
      });
      (json ? console.error : console.log)(`PDF saved to ${saved}`);
    }

    if (json) {
      console.log(JSON.stringify({ version: 1, ...result }, null, 2));
    } else {
      for (const [index, step] of result.steps.entries()) {
        console.log(`${index + 1}. ${step.key} — ${step.matched ? 'OK' : 'CHANGED'}`);
        console.log(`   Expected: ${step.expected}`);
        console.log(`   Actual:   ${step.actual}`);
      }
      console.log(result.passed ? 'All steps matched.' : 'Replay stopped at the first change.');
    }
    if (!result.passed) process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
