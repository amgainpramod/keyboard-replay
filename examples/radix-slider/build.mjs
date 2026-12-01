import { copyFile, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const proposedFixEdits = [
  ['updateValues(min, 0, { commit: true });', 'updateValues(min, valueIndexToChangeRef.current, { commit: true });'],
  ['updateValues(max, values.length - 1, { commit: true });', 'updateValues(max, valueIndexToChangeRef.current, { commit: true });'],
];

export async function buildSlider({ proposedFix = false } = {}) {
  const directory = new URL(proposedFix ? './dist/proposed-fix/' : './dist/', import.meta.url);
  let patchedModules = 0;
  const applyProposedFix = {
    name: 'radix-slider-pr-4281',
    setup(builder) {
      // Apply the two slider handler edits from Radix PR #4281 at revision 9cfee78.
      builder.onLoad({ filter: /[\\/]react-slider[\\/]dist[\\/]index\.mjs$/ }, async ({ path }) => {
        let contents = await readFile(path, 'utf8');
        for (const [before, after] of proposedFixEdits) {
          if (contents.split(before).length !== 2) {
            throw new Error(`Could not locate the expected Radix handler: ${before}`);
          }
          contents = contents.replace(before, after);
        }
        patchedModules++;
        return { contents, loader: 'js' };
      });
    },
  };

  await build({
    absWorkingDir: fileURLToPath(new URL('.', import.meta.url)),
    entryPoints: ['fixture.jsx'],
    outfile: fileURLToPath(new URL('slider.js', directory)),
    bundle: true,
    format: 'iife',
    define: { 'process.env.NODE_ENV': '"production"' },
    plugins: proposedFix ? [applyProposedFix] : [],
  });

  if (proposedFix && patchedModules !== 1) throw new Error('Expected to patch exactly one Radix Slider module.');
  const page = new URL('index.html', directory);
  await copyFile(new URL('./index.html', import.meta.url), page);
  return page;
}
