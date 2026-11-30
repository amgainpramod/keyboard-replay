import { readFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { parseRecording } from '../src/recording.ts';
import { replayKeyboard } from '../src/replay.ts';

async function main() {
  const [file, option, customUrl, ...extra] = process.argv.slice(2);

const validOption =
  option === undefined ||
  (option === '--broken' && customUrl === undefined) ||
  (option === '--url' && Boolean(customUrl));

if (!file || !validOption || extra.length > 0) {
  throw new Error(
    'Usage: npm run replay -- <recording.json> [--broken | --url <address>]',
  );
}

const steps = parseRecording(await readFile(file, 'utf8'));
const pageUrl = customUrl
  ? new URL(customUrl)
  : new URL('../demo/settings.html', import.meta.url);

if (option === '--broken') {
  pageUrl.searchParams.set('broken', '');
}

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
   await page.goto(pageUrl.href);

if (!customUrl) {
  await page.locator('#journey-start').focus();
}
    const result = await replayKeyboard(page, steps);

    for (const [index, step] of result.steps.entries()) {
      console.log(`${index + 1}. ${step.key} — ${step.matched ? 'OK' : 'CHANGED'}`);
      console.log(`   Expected: ${step.expected}`);
      console.log(`   Actual:   ${step.actual}`);
    }
    console.log(result.passed ? 'All steps matched.' : 'Replay stopped at the first change.');
    if (!result.passed) process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
