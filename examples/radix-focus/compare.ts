import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from '@playwright/test';
import { parseRecording } from '../../src/recording.ts';
import { replayKeyboard } from '../../src/replay.ts';

const journey = parseRecording(await readFile(new URL('./journey.json', import.meta.url), 'utf8'));
const browser = await chromium.launch();

try {
  for (const version of ['1.2.1', '1.2.2']) {
    const { outputFiles } = await build({
      absWorkingDir: fileURLToPath(new URL('.', import.meta.url)),
      entryPoints: ['fixture.jsx'],
      bundle: true,
      write: false,
      format: 'iife',
      alias: { 'select-under-test': version === '1.2.1' ? 'select-broken' : 'select-updated' },
      define: { 'process.env.NODE_ENV': '"production"' },
    });

    const page = await browser.newPage();
    try {
      await page.setContent('<!doctype html><html lang="en"><title>Radix focus example</title><div id="root"></div></html>');
      await page.addScriptTag({ content: outputFiles[0].text });
      await page.getByRole('button', { name: 'Preferences' }).waitFor();
      const result = await replayKeyboard(page, journey);

      console.log(`\nRadix Select ${version}`);
      for (const step of result.steps) console.log(`  ${step.key} → ${step.actual}`);
      if (result.failure) console.log(`  Expected after ${result.failure.key}: ${result.failure.expected}`);
      else console.log('  All steps matched.');

      if (version === '1.2.1') {
        if (result.steps.length !== 3 || !result.failure?.actual.startsWith('combobox "Fruit"')) {
          throw new Error('Expected version 1.2.1 to keep focus on Fruit when the dropdown opens.');
        }
      } else if (!result.passed) {
        throw new Error('Expected version 1.2.2 to complete the journey.');
      }
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
