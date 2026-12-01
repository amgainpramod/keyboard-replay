import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
import { build } from 'esbuild';

export async function prepareKeyboardCapture() {
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL('./record-in-page.ts', import.meta.url))],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    write: false,
  });
  const script = outputFiles[0].text;

  return async (page: Page) => {
    await page.evaluate(script);
    return async () => {
      const steps = await page.evaluate(() => window.finishKeyboardReplayRecording?.());
      if (!steps) throw new Error('The page reloaded or navigated during recording. Start a new recording on the target page.');
      if (steps.length === 0) throw new Error('No replayable keys were recorded.');
      return steps;
    };
  };
}
