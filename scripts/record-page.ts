import { resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
import { prepareKeyboardCapture } from '../src/capture.ts';
import { reviewRecording, saveReviewedRecording } from '../src/review.ts';

async function main() {
  const { values } = parseArgs({
    options: { url: { type: 'string' }, output: { type: 'string', default: 'keyboard-journey.json' } },
  });
  if (!values.url || !values.output) throw new Error('Usage: npm run record -- --url <address> [--output <journey.json>]');
  const url = new URL(values.url);
  if (!['http:', 'https:', 'file:'].includes(url.protocol)) throw new Error('Use an HTTP, HTTPS, or local file URL.');
  const output = resolve(values.output);

  const attachRecorder = await prepareKeyboardCapture();
  const browser = await chromium.launch({ headless: false });
  try {
    const page = await browser.newPage();
    await page.goto(url.href);
    const finish = await attachRecorder(page);
    const terminal = createInterface({ input: process.stdin, output: process.stdout });
    const lines = terminal[Symbol.asyncIterator]();
    const ask = async (prompt: string) => {
      process.stdout.write(prompt);
      const line = await lines.next();
      if (line.done) throw new Error('Terminal input closed before saving the recording.');
      return line.value;
    };
    try {
      console.log('Recording. Use the keyboard in the Chromium window and keep the page open.');
      const outcome = await Promise.race([
        ask('When finished, switch back here and press Enter to review. ').then(() => 'review'),
        new Promise(resolve => page.once('close', () => resolve('closed'))),
      ]);
      if (outcome !== 'review') throw new Error('The browser closed before the recording could be reviewed.');
      const terminalIO = { ask, show: console.log };
      const contents = await reviewRecording(await finish(), terminalIO);
      const savedPath = contents === null ? null : await saveReviewedRecording(contents, output, terminalIO);
      console.log(savedPath ? `Saved ${savedPath}` : 'Recording cancelled.');
    } finally {
      terminal.close();
    }
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
