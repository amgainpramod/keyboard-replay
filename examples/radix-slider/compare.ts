import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { parseRecording } from '../../src/recording.ts';
import { replayKeyboard } from '../../src/replay.ts';
import { buildSlider } from './build.mjs';

async function compare(published: URL) {
  const proposed = await buildSlider({ proposedFix: true });
  const journeys = await Promise.all(['home', 'end'].map(async name => {
    const contents = await readFile(new URL(`./${name}.json`, import.meta.url), 'utf8');
    return parseRecording(contents);
  }));
  const browser = await chromium.launch();

  try {
    for (const { label, url, shouldPass } of [
      { label: 'Published Radix Slider 1.6.1', url: published, shouldPass: false },
      { label: 'Radix Slider 1.6.1 with proposed fix', url: proposed, shouldPass: true },
    ]) {
      console.log(`\n${label}`);
      for (const journey of journeys) {
        const page = await browser.newPage();
        try {
          await page.goto(url.href);
          await page.getByRole('slider', { name: 'Minimum' }).waitFor();
          const report = await replayKeyboard(page, journey);
          const lastStep = report.steps.at(-1);
          if (!lastStep) throw new Error('The recording returned no replay steps.');

          console.log(`  ${lastStep.key} · ${report.passed ? 'PASS' : 'FAIL'}`);
          console.log(`    Expected: ${lastStep.expected}`);
          console.log(`    Actual:   ${lastStep.actual}`);
          if (report.passed !== shouldPass || report.steps.length !== journey.length) {
            throw new Error(`Unexpected replay result on ${label}.`);
          }
        } finally {
          await page.close();
        }
      }
    }
    console.log('\nBoth journeys catch the published bug and pass with the proposed fix.');
  } finally {
    await browser.close();
  }
}

const [flag, ...extra] = process.argv.slice(2);
if (extra.length || (flag !== undefined && flag !== '--build-only')) {
  throw new Error('Usage: npm run example:radix-slider -- [--build-only]');
}

const published = await buildSlider();
if (flag === '--build-only') console.log(`Built ${fileURLToPath(published)}`);
else await compare(published);
