import { errors, type Page } from '@playwright/test';

type Role = Parameters<Page['getByRole']>[0];

export type SliderValue = { name: string; value: number };

export type KeyboardStep = {
  key: string;
  focus: { role: Role; name: string } | null;
  sliderValues?: readonly SliderValue[];
};

type StepResult = {
  key: string;
  expected: string;
  actual: string;
  matched: boolean;
};

export async function replayKeyboard(
  page: Page,
  steps: readonly KeyboardStep[],
  onStep?: (step: StepResult) => Promise<void>,
) {
  const results: StepResult[] = [];
  const focused = page.locator(':focus');

  for (const { key, focus, sliderValues } of steps) {
    await page.keyboard.press(key);

    const target = focus
      ? page.getByRole(focus.role, { name: focus.name, exact: true }).and(focused)
      : focused;
    let matched = true;
    try {
      // Widgets can move focus asynchronously after handling a key.
      await target.waitFor({ state: focus ? 'attached' : 'detached', timeout: 750 });
    } catch (error) {
      if (!(error instanceof errors.TimeoutError)) throw error;
      matched = false;
    }

    const hasFocus = (await focused.count()) === 1;
    let actual = 'No focused control';
    if (hasFocus) {
      const snapshot = (await focused.ariaSnapshot()).split('\n')[0].replace(/^- /, '');
      actual = snapshot || await focused.evaluate(element => {
        const role = element.getAttribute('role') || element.localName;
        const name = element.getAttribute('aria-label');
        return `${role}${name ? ` "${name}"` : ''} (absent from accessibility snapshot)`;
      });
    }
    let expected = focus ? `${focus.role} "${focus.name}"` : 'No focused control';

    if (sliderValues) {
      const observations = await Promise.all(sliderValues.map(async ({ name }) => {
        return page.getByRole('slider', { name, exact: true }).evaluateAll(elements => {
          if (elements.length !== 1) return null;
          const slider = elements[0];
          return slider instanceof HTMLInputElement && slider.type === 'range'
            ? slider.value
            : slider.getAttribute('aria-valuenow');
        });
      }));

      expected += ` | ${sliderValues.map(({ name, value }) => `${name}=${value}`).join(', ')}`;
      actual += ` | ${sliderValues.map(({ name }, index) => `${name}=${observations[index] ?? 'unavailable'}`).join(', ')}`;
      matched = matched && sliderValues.every(({ value }, index) => {
        const observed = observations[index];
        return observed !== null && observed.trim() !== '' && Number(observed) === value;
      });
    }

    const result = { key, expected, actual, matched };
    results.push(result);
    if (onStep) await onStep(result);

    if (!matched) return { passed: false, steps: results, failure: result };
  }

  return { passed: true, steps: results, failure: null };
}
