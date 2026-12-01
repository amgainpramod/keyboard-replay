const recorder = document.getElementById('recorder');
recorder.innerHTML = `
  <h2 id="recorder-title">Record your keys</h2>
  <button id="toggle-recording" type="button">Record</button>
  <button id="save-recording" type="button" disabled>Save recording</button>
  <p id="recording-status" role="status">Ready to record.</p>
  <ol id="recorded-steps" aria-label="Recorded steps"></ol>
`;
const recordButton = document.getElementById('toggle-recording');
const saveButton = document.getElementById('save-recording');
const recordingStatus = document.getElementById('recording-status');
const recordedSteps = document.getElementById('recorded-steps');
const journeyStart = document.getElementById('journey-start');
const supportedKeys = new Set(['Tab', 'Enter', 'Escape', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End']);
const pendingKeys = new Map();
const steps = [];
let recording = false;

recordButton.addEventListener('click', () => {
  recording = !recording;
  recordButton.textContent = recording ? 'Stop recording' : 'Record';
  pendingKeys.clear();
  saveButton.disabled = recording || steps.length === 0;

  if (recording) {
    steps.length = 0;
    recordedSteps.replaceChildren();
    recordingStatus.textContent = 'Recording. Try Tab, Enter, then Esc.';
    journeyStart.focus();
  } else {
    recordingStatus.textContent = 'Recording stopped.';
  }
});

saveButton.addEventListener('click', () => {
  const file = new Blob([JSON.stringify({ version: 1, steps }, null, 2) + '\n'], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(file);
  const download = document.createElement('a');
  download.href = url;
  download.download = recorder.dataset.filename ?? 'keyboard-journey.json';
  download.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

document.addEventListener('keydown', (event) => {
  if (!recording || recorder.contains(event.target) || !supportedKeys.has(event.key)) return;
  if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;

  pendingKeys.set(event.code, event.shiftKey ? `Shift+${event.key}` : event.key);
});

document.addEventListener('keyup', (event) => {
  const key = pendingKeys.get(event.code);
  pendingKeys.delete(event.code);
  if (!key || recorder.contains(event.target)) return;

  // By keyup, the browser has already applied Tab and the dialog's key actions.
  const focused = document.activeElement;
  const roles = { button: 'button', a: 'link', h1: 'heading' };
  const role = focused?.matches('[role="slider"], input[type="range"]') ? 'slider' : roles[focused?.localName];
  const name = focused?.getAttribute('aria-label')?.trim() || focused?.textContent.trim();
  const focus = role && name ? { role, name } : null;
  steps.push({ key, focus });

  const step = document.createElement('li');
  const keyLabel = key.replace('Shift+', 'Shift + ').replace('Escape', 'Esc');
  step.textContent = `${keyLabel} → ${focus?.name ?? 'No focused control'}`;
  recordedSteps.append(step);
});
