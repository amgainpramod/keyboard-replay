import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { explainFailure, explanationProviders, parseFailureEvidence } from '../src/explain.ts';

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { provider: { type: 'string' } },
  });
  const [file] = positionals;
  const provider = values.provider ?? (process.env.GROQ_API_KEY?.trim() ? 'groq' : 'openai');
  if (!file || positionals.length !== 1 || (provider !== 'groq' && provider !== 'openai')) {
    throw new Error('Usage: npm run explain -- <replay-report.json> [--provider groq|openai]');
  }

  const evidence = parseFailureEvidence(await readFile(file, 'utf8'));
  if (!evidence) {
    console.log('All steps matched. There is no failure to explain.');
    return;
  }

  const { keyVariable, modelVariable, defaultModel } = explanationProviders[provider];
  const apiKey = process.env[keyVariable]?.trim();
  if (!apiKey) throw new Error(`Set ${keyVariable} before requesting an explanation.`);
  const model = process.env[modelVariable]?.trim() || defaultModel;
  const explanation = await explainFailure(evidence, { provider, apiKey, model });

  console.log(`Replay failed at step ${evidence.stepNumber} (${evidence.failure.key}).\n`);
  console.log(`What happened\n${explanation.summary}\n`);
  console.log(`Where to look\n${explanation.whereToLook}\n`);
  console.log(`Suggested test assertion\n${explanation.suggestedAssertion}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
