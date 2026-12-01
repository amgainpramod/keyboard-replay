import { test, expect } from '@playwright/test';
import { prepareKeyboardCapture } from '../src/capture';
import { parseRecording, serializeRecording } from '../src/recording';
import { replayKeyboard } from '../src/replay';

test('records a page with no demo controls and replays the saved journey', async ({ page }) => {
  const contents = `
    <button aria-labelledby="button-name">▶</button>
    <span id="button-name">Play preview</span>
    <label for="search">Find a dialogue</label>
    <input id="search" type="search">
    <label><input id="feedback" type="checkbox">Include feedback</label>
  `;
  await page.setContent(contents);
  const attach = await prepareKeyboardCapture();
  const finish = await attach(page);

  for (const key of ['Tab', 'Tab', 'Tab', 'Space', 'Shift+Tab']) await page.keyboard.press(key);
  const steps = parseRecording(serializeRecording(await finish()));
  expect(steps).toEqual([
    { key: 'Tab', focus: { role: 'button', name: 'Play preview' } },
    { key: 'Tab', focus: { role: 'searchbox', name: 'Find a dialogue' } },
    { key: 'Tab', focus: { role: 'checkbox', name: 'Include feedback' } },
    { key: 'Space', focus: { role: 'checkbox', name: 'Include feedback' } },
    { key: 'Shift+Tab', focus: { role: 'searchbox', name: 'Find a dialogue' } },
  ]);

  await page.setContent(contents);
  const replay = await replayKeyboard(page, steps);
  expect(replay.passed, JSON.stringify(replay.failure)).toBe(true);
  await expect(page.getByRole('checkbox')).toBeChecked();
});

test('explains when the recorder cannot save after a full navigation', async ({ page }) => {
  await page.goto('data:text/html,<button>Before</button>');
  const attach = await prepareKeyboardCapture();
  const finish = await attach(page);
  await page.keyboard.press('Tab');
  await page.goto('data:text/html,<button>After</button>');
  await expect(finish()).rejects.toThrow('page reloaded or navigated');
});
