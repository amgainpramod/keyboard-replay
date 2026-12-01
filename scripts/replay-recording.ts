import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
import { parseRecording } from '../src/recording.ts';
import { replayKeyboard } from '../src/replay.ts';

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      broken: { type: 'boolean' },
      url: { type: 'string' },
      json: { type: 'boolean' },
    },
  });
  const { broken, url: customUrl, json } = values;
  const [file] = positionals;
  if (!file || positionals.length !== 1 || customUrl === '' || (broken && customUrl)) {
    throw new Error('Usage: npm run replay -- <recording.json> [--broken | --url <address>] [--json]');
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
    const result = await replayKeyboard(page, steps);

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
