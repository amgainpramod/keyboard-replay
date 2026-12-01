import type { KeyboardStep, SliderValue } from './replay.ts';

export const replayKeys = ['Tab', 'Enter', 'Escape', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'] as const;
export type ObservedStep = { key: string; focus: { role: string | null; name: string } | null };

const keys: ReadonlySet<string> = new Set(replayKeys);
const supportedRoles = new Set([
  'button', 'link', 'heading', 'combobox', 'option', 'slider', 'searchbox', 'textbox',
  'checkbox', 'radio', 'switch', 'tab', 'listbox', 'menuitem', 'menuitemcheckbox', 'menuitemradio',
]);

export function isSupportedFocusRole(role: string): boolean {
  return supportedRoles.has(role);
}

function isSliderValue(value: unknown): value is SliderValue {
  return !!value && typeof value === 'object' && 'name' in value && 'value' in value
    && typeof value.name === 'string' && value.name.trim().length > 0
    && typeof value.value === 'number' && Number.isFinite(value.value);
}

function isStep(value: unknown): value is KeyboardStep {
  if (!value || typeof value !== 'object' || !('key' in value) || !('focus' in value)) return false;
  if (typeof value.key !== 'string' || !keys.has(value.key.replace(/^Shift\+/, ''))) return false;
  if ('sliderValues' in value && (!Array.isArray(value.sliderValues)
    || value.sliderValues.length === 0 || !value.sliderValues.every(isSliderValue))) return false;

  const { focus } = value;
  if (focus === null) return true;
  if (!focus || typeof focus !== 'object' || !('role' in focus) || !('name' in focus)) return false;

  const { role, name } = focus;
  return typeof role === 'string' && isSupportedFocusRole(role)
    && typeof name === 'string' && name.trim().length > 0;
}

export function parseRecording(contents: string): KeyboardStep[] {
  const recording: unknown = JSON.parse(contents);
  if (!recording || typeof recording !== 'object' || !('version' in recording) || recording.version !== 1) {
    throw new Error('Expected a Keyboard Replay recording with version 1.');
  }
  if (!('steps' in recording) || !Array.isArray(recording.steps) || recording.steps.length === 0) {
    throw new Error('The recording must contain at least one step.');
  }
  const invalidStep = recording.steps.findIndex(step => !isStep(step));
  if (invalidStep !== -1) {
    throw new Error(`Step ${invalidStep + 1} needs a supported key, a named focus target or null, and valid slider values when supplied.`);
  }
  return recording.steps;
}

export function serializeRecording(steps: readonly ObservedStep[]): string {
  const contents = JSON.stringify({ version: 1, steps }, null, 2);
  parseRecording(contents);
  return `${contents}\n`;
}
