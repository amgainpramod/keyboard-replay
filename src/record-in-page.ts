import { computeAccessibleName, getRole } from 'dom-accessibility-api';
import { replayKeys, type ObservedStep } from './recording.ts';

declare global {
  interface Window {
    finishKeyboardReplayRecording?: () => ObservedStep[];
  }
}

const controller = new AbortController();
const keys: ReadonlySet<string> = new Set(replayKeys);
const steps: ObservedStep[] = [];
const heldKeys = new Map<string, string>();
let pendingKey: string | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;

function captureFocus() {
  if (!pendingKey) return;
  clearTimeout(timer);
  const active = document.activeElement;
  const focus = active && active !== document.body && active !== document.documentElement
    ? { role: getRole(active), name: computeAccessibleName(active) }
    : null;
  steps.push({ key: pendingKey, focus });
  pendingKey = undefined;
}

document.addEventListener('keydown', event => {
  if (!event.isTrusted || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
  const key = event.key === ' ' ? 'Space' : event.key;
  if (!keys.has(key)) return;

  // Save the previous observation before the next key can change focus.
  captureFocus();
  heldKeys.set(event.code || event.key, event.shiftKey ? `Shift+${key}` : key);
}, { capture: true, signal: controller.signal });

document.addEventListener('keyup', event => {
  if (!event.isTrusted) return;
  const code = event.code || event.key;
  const key = heldKeys.get(code);
  heldKeys.delete(code);
  if (!key) return;

  captureFocus();
  pendingKey = key;
  timer = setTimeout(captureFocus, 150);
}, { capture: true, signal: controller.signal });

window.finishKeyboardReplayRecording = () => {
  captureFocus();
  controller.abort();
  delete window.finishKeyboardReplayRecording;
  return steps;
};
