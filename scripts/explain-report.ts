import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { isExplanationProvider, parseFailureEvidence, requestExplanation } from '../src/explain.ts';

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { provider: { type: 'string' } },
  });
  const [file] = positionals;
  const { provider } = values;
  if (!file || positionals.length !== 1 || (provider !== undefined && !isExplanationProvider(provider))) {
    throw new Error('Usage: npm run explain -- <replay-report.json> [--provider groq|openai]');
  }

  const evidence = parseFailureEvidence(await readFile(file, 'utf8'));
  if (!evidence) {
    console.log('All steps matched. There is no failure to explain.');
    return;
  }

  const { explanation } = await requestExplanation(evidence, provider);

  console.log(`Replay failed at step ${evidence.stepNumber} (${evidence.failure.key}).\n`);
  console.log(`What happened\n${explanation.summary}\n`);
  console.log(`Where to look\n${explanation.whereToLook}\n`);
  console.log(`What to do\n${explanation.suggestedFix}\n`);
  if (explanation.suggestedCode) console.log(`Example code to adapt\n${explanation.suggestedCode}\n`);
  console.log(`Suggested test assertion\n${explanation.suggestedAssertion}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
