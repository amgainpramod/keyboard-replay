import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { replayKeyboard, type KeyboardStep } from '../src/replay';
import { parseRecording } from '../src/recording';

const demo = new URL('../demo/settings.html', import.meta.url);

const settingsJourney: KeyboardStep[] = [
  { key: 'Tab', focus: { role: 'button', name: 'Settings' } },
  { key: 'Enter', focus: { role: 'button', name: 'Close' } },
  { key: 'Escape', focus: { role: 'button', name: 'Settings' } },
];

test('the working dialog returns focus to Settings', async ({ page }, testInfo) => {
  await page.goto(demo.href);
  const report = await replayKeyboard(page, settingsJourney);

  await testInfo.attach('Keyboard Replay', {
    body: JSON.stringify(report, null, 2),
    contentType: 'application/json',
  });

  expect(report.passed, JSON.stringify(report.failure)).toBe(true);
  expect(report.steps).toHaveLength(3);
});

test('the replay catches the broken dialog at Escape', async ({ page }, testInfo) => {
  await page.goto(demo.href);
  await page.getByRole('link', { name: 'Try the broken version' }).click();
  await expect(page.getByText('Version: broken')).toBeVisible();
  const report = await replayKeyboard(page, settingsJourney);

  await testInfo.attach('Keyboard Replay', {
    body: JSON.stringify(report, null, 2),
    contentType: 'application/json',
  });

  expect(report.passed).toBe(false);
  expect(report.steps.map(({ matched }) => matched)).toEqual([true, true, false]);
  expect(report.failure).toEqual({
    key: 'Escape',
    expected: 'button "Settings"',
    actual: 'No focused control',
    matched: false,
  });

  await page.getByRole('link', { name: 'Go back to the working version' }).click();
  await expect(page.getByText('Version: working')).toBeVisible();
});

for (const version of ['working', 'broken']) {
  test(`the recorder shows and saves each step on the ${version} page`, async ({ page }, testInfo) => {
    const versionUrl = new URL(demo);
    if (version === 'broken') versionUrl.searchParams.set('broken', '');
    await page.goto(versionUrl.href);

    const record = page.getByRole('button', { name: 'Record', exact: true });
    const save = page.getByRole('button', { name: 'Save recording' });
    await expect(save).toBeDisabled();
    await record.focus();
    await page.keyboard.press('Enter');
    const steps = page.getByRole('list', { name: 'Recorded steps' }).getByRole('listitem');
    await expect(steps).toHaveCount(0);

    for (const { key } of settingsJourney) await page.keyboard.press(key);

    const finalFocus = version === 'working' ? 'Settings' : 'No focused control';
    await expect(steps).toHaveText(['Tab → Settings', 'Enter → Close', `Esc → ${finalFocus}`]);

    await page.getByRole('button', { name: 'Stop recording' }).click();
    await page.keyboard.press('Shift+Tab');
    await expect(steps).toHaveCount(3);

    const downloadEvent = page.waitForEvent('download');
    await save.click();
    const download = await downloadEvent;
    expect(download.suggestedFilename()).toBe('keyboard-journey.json');
    const path = testInfo.outputPath('keyboard-journey.json');
    await download.saveAs(path);
    const savedSteps = parseRecording(await readFile(path, 'utf8'));
    const expectedSteps = version === 'working'
      ? settingsJourney
      : [...settingsJourney.slice(0, 2), { key: 'Escape', focus: null }];
    expect(savedSteps).toEqual(expectedSteps);

    await record.click();
    await expect(steps).toHaveCount(0);
    await expect(save).toBeDisabled();
  });
}

test('Feedback can record and replay its own journey', async ({ page }, testInfo) => {
  const feedbackUrl = new URL('../demo/feedback.html', import.meta.url);
  await page.goto(feedbackUrl.href);
  await page.getByRole('button', { name: 'Record', exact: true }).click();
  for (const key of ['Tab', 'Enter', 'Escape']) await page.keyboard.press(key);
  await expect(page.getByRole('list', { name: 'Recorded steps' }).getByRole('listitem'))
    .toHaveText(['Tab → Feedback', 'Enter → Dismiss', 'Esc → Feedback']);
  await page.getByRole('button', { name: 'Stop recording' }).click();

  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save recording' }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe('feedback-journey.json');
  const path = testInfo.outputPath('feedback-journey.json');
  await download.saveAs(path);
  const journey = parseRecording(await readFile(path, 'utf8'));

  await page.reload();
  const report = await replayKeyboard(page, journey);
  expect(report.passed, JSON.stringify(report.failure)).toBe(true);
  expect(report.steps).toHaveLength(3);
});

test('replay checks slider values even when focus matches', async ({ page }) => {
  await page.setContent('<input type="range" aria-label="Minimum" value="20"><input type="range" aria-label="Maximum" value="80">');
  const minimum = { role: 'slider', name: 'Minimum' } as const;
  const steps = parseRecording(JSON.stringify({ version: 1, steps: [
    { key: 'Tab', focus: minimum, sliderValues: [{ name: 'Minimum', value: 20 }] },
    { key: 'Home', focus: minimum, sliderValues: [{ name: 'Minimum', value: 0 }, { name: 'Maximum', value: 20 }] },
  ] }));
  const result = await replayKeyboard(page, steps);
  expect(result.steps.map(step => step.matched)).toEqual([true, false]);
  expect(result.failure?.actual).toContain('Minimum=0, Maximum=80');
  expect(result.failure?.expected).toContain('Minimum=0, Maximum=20');
});
