import { writeFile } from 'node:fs/promises';
import { basename, join, parse, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { errors, type Browser, type Page } from '@playwright/test';
import type { Explanation } from './explain.ts';
import type { replayKeyboard } from './replay.ts';

type ReplayResult = Awaited<ReturnType<typeof replayKeyboard>>;
export type PdfFeedback = { source: string; explanation: Explanation } | { unavailable: string };

export async function captureReplayEvidence(page: Page): Promise<Buffer | null> {
  try {
    return await page.screenshot({
      type: 'jpeg',
      quality: 84,
      timeout: 7000,
      style: ':focus { outline: 3px solid #1559d2 !important; outline-offset: 3px !important; }',
    });
  } catch (error) {
    if (!(error instanceof errors.TimeoutError)) throw error;
    return null;
  }
}

const htmlEntities: Record<string, string> = {
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, char => htmlEntities[char]);
}

function describeTarget(url: URL) {
  if (url.protocol === 'file:') return basename(fileURLToPath(url));
  return url.origin === 'null' ? url.protocol : `${url.origin}${url.pathname}`;
}

function renderFeedback(feedback?: PdfFeedback) {
  if (!feedback) return '';
  if ('unavailable' in feedback) {
    return `<section class="feedback"><h2>AI feedback unavailable</h2><p>${escapeHtml(feedback.unavailable)}</p></section>`;
  }

  const { summary, whereToLook, suggestedFix, suggestedCode, suggestedAssertion } = feedback.explanation;
  const notes = [
    ['What happened', summary],
    ['Where to look', whereToLook],
    ['What to do', suggestedFix],
    ['How to verify', suggestedAssertion],
  ].map(([label, note]) => `<div><h3>${label}</h3><p>${escapeHtml(note)}</p></div>`).join('');
  const example = suggestedCode
    ? `<div class="feedback-code"><h3>Example code to adapt</h3><pre><code>${escapeHtml(suggestedCode)}</code></pre></div>`
    : '';
  return `<section class="feedback" aria-label="AI feedback">
    <div class="feedback-heading"><h2>AI feedback</h2><span>${escapeHtml(feedback.source)}</span></div>
    <div class="feedback-notes">${notes}</div>
    ${example}
  </section>`;
}

function documentHtml(title: string, target: URL, result: ReplayResult, images: readonly (Buffer | null)[], feedback?: PdfFeedback) {
  const matched = result.steps.filter(step => step.matched).length;
  const headline = result.passed ? 'All steps matched' : `Change at step ${result.steps.length}`;
  const generated = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short',
  }).format(new Date());
  const details = result.failure
    ? `<div class="summary-row"><div><span class="label">Expected after ${escapeHtml(result.failure.key)}</span><p>${escapeHtml(result.failure.expected)}</p></div><div><span class="label">Observed</span><p>${escapeHtml(result.failure.actual)}</p></div></div>`
    : '';
  const cards = result.steps.map((step, index) => {
    const screenshot = images[index];
    const evidence = screenshot
      ? `<img class="screenshot" src="data:image/jpeg;base64,${screenshot.toString('base64')}" alt="Browser viewport after ${escapeHtml(step.key)}. ${escapeHtml(step.actual)}.">`
      : '<p class="missing">Screenshot unavailable for this step.</p>';
    return `<section class="step ${step.matched ? '' : 'changed'}">
      <div class="step-header"><h2>Step ${index + 1} <kbd>${escapeHtml(step.key)}</kbd></h2><span class="status">${step.matched ? 'Matched' : 'Changed'}</span></div>
      <div class="comparison"><div><span class="label">Expected</span><p>${escapeHtml(step.expected)}</p></div><div><span class="label">Observed</span><p>${escapeHtml(step.actual)}</p></div></div>
      ${evidence}
    </section>`;
  }).join('\n');

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Keyboard Replay report</title><style>
  @page { size: A4; }
  * { box-sizing: border-box; }
  body { margin: 0; color: #172238; background: #fff; font: 12px/1.4 'Segoe UI', Arial, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  h1, h2, h3, p { margin: 0; }
  .summary { border-top: 5px solid #1559d2; background: #f1f5fc; padding: 18px 22px 16px; margin-bottom: 15px; break-inside: avoid; }
  h1 { font-size: 30px; line-height: 1.15; letter-spacing: -.6px; }
  .page-title { font-size: 15px; font-weight: 600; margin-top: 5px; overflow-wrap: anywhere; }
  .target { color: #40526d; margin-top: 1px; overflow-wrap: anywhere; }
  .verdict { display: flex; align-items: center; gap: 12px; margin-top: 13px; }
  .verdict strong, .status { display: inline-block; font-weight: 700; color: #135a43; background: #e0f2e9; padding: 4px 9px; border-radius: 4px; }
  .verdict.changed strong, .step.changed .status { color: #8d3224; background: #fce7df; }
  .matched-count { color: #40526d; }
  .summary-row, .comparison { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 14px; }
  .summary-row { margin-top: 12px; padding-top: 9px; border-top: 1px solid #cfdaeb; }
  .label { display: block; color: #40526d; font-size: 10px; font-weight: 700; letter-spacing: .4px; text-transform: uppercase; margin-bottom: 2px; }
  .comparison p, .summary-row p { overflow-wrap: anywhere; }
  .feedback { border: 1px solid #d5ddec; border-left: 4px solid #544cb2; padding: 12px 16px 14px; margin-bottom: 14px; border-radius: 5px; break-inside: avoid; background: #f8f8fe; }
  .feedback-heading { display: flex; align-items: baseline; justify-content: space-between; flex-wrap: wrap; gap: 3px 12px; }
  .feedback-heading span { color: #4e4b72; font-size: 10px; overflow-wrap: anywhere; }
  .feedback-notes { margin-top: 8px; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px 17px; }
  .feedback h3 { font-size: 11px; color: #363174; margin-bottom: 2px; }
  .feedback p { overflow-wrap: anywhere; }
  .feedback-code { margin-top: 10px; }
  .feedback-code pre { margin: 4px 0 0; padding: 9px 11px; border: 1px solid #d8dcef; border-radius: 4px; background: #eef0f9; color: #1c263f; font: 10px/1.3 Consolas, monospace; white-space: pre-wrap; overflow-wrap: anywhere; }
  .legend { color: #40526d; font-size: 11px; margin: 0 0 11px 1px; }
  .step { padding: 11px 13px 12px; border: 1px solid #d6dfeb; border-radius: 6px; margin-bottom: 13px; break-inside: avoid; }
  .step.changed { border-left: 4px solid #ad4836; }
  .step-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  h2 { font-size: 16px; }
  kbd { font: 600 12px/1.2 Consolas, monospace; margin-left: 7px; padding: 3px 6px; background: #edf2f9; border-radius: 3px; }
  .status { font-size: 10px; }
  .comparison { margin: 8px 0 9px; }
  .screenshot { display: block; width: 100%; height: 78mm; object-fit: contain; background: #f0f3f8; border: 1px solid #d6dfeb; border-radius: 3px; }
  .missing { background: #f0f3f8; color: #40526d; padding: 10px; }
</style></head><body>
  <header class="summary">
    <h1>Keyboard Replay report</h1>
    <p class="page-title">${escapeHtml(title || 'Browser replay')}</p>
    <p class="target">${escapeHtml(describeTarget(target))}</p>
    <p class="target">${escapeHtml(generated)}</p>
    <div class="verdict ${result.passed ? '' : 'changed'}"><strong>${headline}</strong><span class="matched-count">${matched} of ${result.steps.length} executed steps matched</span></div>
    ${details}
  </header>
  <main aria-label="Replay steps">
    ${renderFeedback(feedback)}
    <p class="legend">The blue outline marks keyboard focus where a control had it.</p>
    ${cards}
  </main>
</body></html>`;
}

export async function writeReplayPdf(
  browser: Browser,
  outputPath: string,
  { title, target, result, images, feedback }: {
    title: string; target: URL; result: ReplayResult; images: readonly (Buffer | null)[]; feedback?: PdfFeedback;
  },
) {
  const report = await browser.newPage();
  let pdf: Buffer;
  try {
    await report.setContent(documentHtml(title, target, result, images, feedback), { waitUntil: 'load' });
    pdf = await report.pdf({
      format: 'A4',
      tagged: true,
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: '<span></span>',
      footerTemplate: '<div style="width:100%; padding:0 14mm; display:flex; justify-content:space-between; color:#40526d; font:9px Arial,sans-serif;"><span>Keyboard Replay</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>',
      margin: { top: '13mm', right: '14mm', bottom: '14mm', left: '14mm' },
    });
  } finally {
    await report.close();
  }

  const requested = resolve(outputPath);
  const { dir, name, ext } = parse(requested);
  let path = requested;
  for (let suffix = 2; ; suffix++) {
    try {
      await writeFile(path, pdf, { flag: 'wx' });
      return path;
    } catch (error) {
      if (!(error instanceof Error) || !('code' in error) || error.code !== 'EEXIST') throw error;
      path = join(dir, `${name}-${suffix}${ext}`);
    }
  }
}
