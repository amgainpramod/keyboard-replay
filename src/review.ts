import { writeFile } from 'node:fs/promises';
import { join, parse, resolve } from 'node:path';
import { isSupportedFocusRole, serializeRecording, type ObservedStep } from './recording.ts';

type ReviewIO = {
  ask: (prompt: string) => Promise<string>;
  show: (message: string) => void;
};

export async function reviewRecording(observed: readonly ObservedStep[], { ask, show }: ReviewIO) {
  const steps = [...observed];
  while (true) {
    show('\nReview the expected focus after each key.');
    for (const [index, { key, focus }] of steps.entries()) {
      const target = focus === null ? 'No focused control (check this is expected)'
        : focus.role && focus.name ? `${focus.role} "${focus.name}"`
          : 'Unidentified control (edit before saving)';
      show(`${index + 1}. ${key} → ${target}`);
    }

    const answer = (await ask('Press Enter to save, type a step number to edit, or type q to cancel. ')).trim();
    if (answer.toLowerCase() === 'q') return null;
    if (answer === '') {
      try {
        return serializeRecording(steps);
      } catch (error) {
        show(error instanceof Error ? error.message : String(error));
        continue;
      }
    }

    const stepNumber = Number(answer);
    if (!Number.isInteger(stepNumber) || stepNumber < 1 || stepNumber > steps.length) {
      show('Choose one of the displayed step numbers.');
      continue;
    }

    const index = stepNumber - 1;
    const step = steps[index];
    const defaultRole = step.focus?.role ?? (step.focus === null ? 'none' : '');
    const role = (await ask(`Expected role${defaultRole ? ` [${defaultRole}]` : ''} (e.g. button, link, or none) `))
      .trim().toLowerCase() || defaultRole;
    if (role === 'none') {
      steps[index] = { ...step, focus: null };
      continue;
    }
    if (!isSupportedFocusRole(role)) {
      show('Choose a supported role, such as button, link, searchbox, or slider.');
      continue;
    }

    const defaultName = step.focus?.name ?? '';
    const name = (await ask(`Expected control name${defaultName ? ` [${defaultName}]` : ''} `)).trim() || defaultName;
    if (!name) {
      show('Enter the control name, such as Pause audio sample.');
      continue;
    }
    steps[index] = { ...step, focus: { role, name } };
  }
}

export async function saveReviewedRecording(contents: string, requestedPath: string, { ask, show }: ReviewIO) {
  const { dir, name, ext } = parse(requestedPath);
  let output = requestedPath;
  let suffix = 2;
  while (true) {
    try {
      await writeFile(output, contents, { encoding: 'utf8', flag: 'wx' });
      return output;
    } catch (error) {
      if (!(error instanceof Error) || !('code' in error) || error.code !== 'EEXIST') throw error;
    }

    show(`A file already exists at ${output}. Your reviewed steps are still ready to save.`);
    const suggestion = join(dir, `${name}-${suffix++}${ext}`);
    const answer = (await ask(`Enter for ${suggestion}, type a different filename, or type q to cancel. `)).trim();
    if (answer.toLowerCase() === 'q') return null;
    output = answer ? resolve(answer) : suggestion;
  }
}
