import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { test, expect } from '@playwright/test';
import { parseRecording } from '../src/recording';
import { reviewRecording, saveReviewedRecording } from '../src/review';

test('reviews a recorded focus loss and saves the corrected expectation', async () => {
  const observed = [{ key: 'Enter', focus: null }];
  const replies = ['1', 'button', 'Pause audio sample', ''];
  const displayed: string[] = [];
  const recording = await reviewRecording(observed, {
    ask: async () => {
      const reply = replies.shift();
      if (reply === undefined) throw new Error('Unexpected review prompt.');
      return reply;
    },
    show: message => displayed.push(message),
  });

  expect(displayed).toContain('1. Enter → No focused control (check this is expected)');
  expect(displayed).toContain('1. Enter → button "Pause audio sample"');
  expect(parseRecording(recording ?? '')).toEqual([
    { key: 'Enter', focus: { role: 'button', name: 'Pause audio sample' } },
  ]);
  expect(observed[0].focus).toBeNull();
});

test('allows an unrecognized focus target to be reviewed or discarded', async () => {
  const replies = ['', 'q'];
  const displayed: string[] = [];
  const recording = await reviewRecording([{ key: 'Tab', focus: { role: null, name: '' } }], {
    ask: async () => {
      const reply = replies.shift();
      if (reply === undefined) throw new Error('Unexpected review prompt.');
      return reply;
    },
    show: message => displayed.push(message),
  });

  expect(displayed).toContain('1. Tab → Unidentified control (edit before saving)');
  expect(displayed.join('\n')).toContain('Step 1 needs a supported key');
  expect(recording).toBeNull();
});

test('keeps the reviewed steps and the existing files on a filename collision', async ({}, testInfo) => {
  const requested = testInfo.outputPath('journey.json');
  const second = testInfo.outputPath('journey-2.json');
  const third = testInfo.outputPath('journey-3.json');
  await mkdir(dirname(requested), { recursive: true });
  await writeFile(requested, 'first recording');
  await writeFile(second, 'second recording');

  const prompts: string[] = [];
  const result = await saveReviewedRecording('reviewed recording', requested, {
    ask: async prompt => {
      prompts.push(prompt);
      return '';
    },
    show: () => {},
  });

  expect(result).toBe(third);
  expect(prompts).toHaveLength(2);
  expect(await readFile(requested, 'utf8')).toBe('first recording');
  expect(await readFile(second, 'utf8')).toBe('second recording');
  expect(await readFile(third, 'utf8')).toBe('reviewed recording');
});
