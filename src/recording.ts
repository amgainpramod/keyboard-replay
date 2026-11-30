import type { KeyboardStep } from './replay.ts';

const keyPattern = /^(Shift\+)?(Tab|Enter|Escape|ArrowUp|ArrowDown|ArrowLeft|ArrowRight)$/;

function isStep(value: unknown): value is KeyboardStep {
  if (!value || typeof value !== 'object' || !('key' in value) || !('focus' in value)) return false;
  if (typeof value.key !== 'string' || !keyPattern.test(value.key)) return false;

  const { focus } = value;
  if (focus === null) return true;
  if (!focus || typeof focus !== 'object' || !('role' in focus) || !('name' in focus)) return false;

  const { role, name } = focus;
  return (role === 'button' || role === 'link' || role === 'heading')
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
  if (!recording.steps.every(isStep)) {
    throw new Error('Each step must contain a supported key and a valid focus target.');
  }
  return recording.steps;
}
