import type { Page } from '@playwright/test';

type Role = Parameters<Page['getByRole']>[0];

export type KeyboardStep = {
  key: string;
  focus: { role: Role; name: string } | null;
};

type StepResult = {
  key: string;
  expected: string;
  actual: string;
  matched: boolean;
};

export async function replayKeyboard(page: Page, steps: readonly KeyboardStep[]) {
  const results: StepResult[] = [];
  const focused = page.locator(':focus');

  for (const { key, focus } of steps) {
    await page.keyboard.press(key);

    const hasFocus = (await focused.count()) === 1;
    const matched = focus
      ? (await page.getByRole(focus.role, { name: focus.name, exact: true }).and(focused).count()) === 1
      : !hasFocus;
    const actual = hasFocus
      ? (await focused.ariaSnapshot()).split('\n')[0].replace(/^- /, '')
      : 'No focused control';
    const expected = focus ? `${focus.role} "${focus.name}"` : 'No focused control';

    const result = { key, expected, actual, matched };
    results.push(result);

    if (!matched) return { passed: false, steps: results, failure: result };
  }

  return { passed: true, steps: results, failure: null };
}
