# Keyboard Replay

Keyboard Replay is a small Playwright prototype that replays a keyboard journey and reports the first step where focus goes somewhere unexpected.

## Record your own steps

Open [the demo page](demo/settings.html) on the working version. Select **Record**, then press **Tab**, **Enter**, and **Esc**. The list shows where focus landed after each key. Select **Stop recording**, then **Save recording**. Your browser downloads `keyboard-journey.json`, which stores each key and its focus target.

### Record on your own site

With Node.js 24 and the full Chromium browser installed via `npx playwright install chromium`, run:

```sh
npm run record -- --url https://your-site.example/ --output my-journey.json
```

1. In the Chromium window that opens, press the keys for one known-good task. Start with a short sequence such as Tab and Enter. Allow the page to settle between keys.
2. Leave Chromium open, switch back to the terminal, and press Enter to review the captured steps. Type a step number if the captured focus differs from what you expect, then enter the expected control type and name. For example, change a step that lost focus to role `button` and name `Pause audio sample`.
3. Press Enter at the review prompt to save, or type `q` to discard the recording. If the filename already exists, the command keeps your reviewed steps and offers a numbered filename. Press Enter to use it or type a different name.
4. Replay the file from the same URL:

```sh
npm run replay -- my-journey.json --url https://your-site.example/
```

The recorder saves navigation and activation keys and the named control that receives focus. It skips typed letters, and the first version is scoped to one page and the main document frame. A full reload or navigation requires a new recording on the destination page. Record the behaviour you want to preserve. If you start with a broken interaction, correct the expected target in the saved file before using it as a regression test.

## Replay a saved recording

With Node.js 24 and the project set up below, run these commands from the project directory. Replace `path/to` with the folder where your browser saved the file. On PowerShell, you can use `npm.cmd`.

```sh
npm run replay -- "path/to/keyboard-journey.json"
npm run replay -- "path/to/keyboard-journey.json" --broken
```

The same recording should match all three steps on the working page. On the broken page, the last step reports that focus went missing. The command exits with code `1` when it finds a change, so it can later serve as a check in an automated workflow.

## Choose another page

`--url` tells the command where to run the steps. The recording file tells it which keys to press and which controls to expect. Try both with the [Feedback demo](demo/feedback.html) and its [sample journey](demo/feedback-journey.json). From this directory in PowerShell:

```powershell
$feedbackUrl = ([uri](Resolve-Path -LiteralPath 'demo/feedback.html').Path).AbsoluteUri
npm.cmd run replay -- 'demo/feedback-journey.json' --url $feedbackUrl
```

To create your own Feedback journey, open the Feedback page and use **Record**, **Tab**, **Enter**, **Esc**, **Stop recording**, and **Save recording**. Run the same command with the path to the downloaded file in place of `demo/feedback-journey.json`.

## Export a replay report

Add `--json` to get a report another tool can read. This report includes the verdict, the steps that ran, and the first change, if there was one. Use `npm --silent` to keep npm's script heading out of the JSON. In PowerShell:

```powershell
$feedbackUrl = ([uri](Resolve-Path -LiteralPath 'demo/feedback.html').Path).AbsoluteUri
npm.cmd --silent run replay -- 'demo/feedback-journey.json' --url $feedbackUrl --json
```

A passed replay exits with `0` and has `"failure": null`. A keyboard change still exits with `1` and fills in `failure` with the key, expected result, and actual result. This option prints the report locally and keeps the usual text output as the default.

## Save a PDF with browser screenshots

Add `--pdf` and a filename to save a printable report. It includes the result, the expected and observed focus for every executed step, and a browser screenshot after each step. A blue outline highlights where keyboard focus was captured. The browser stops at the first mismatch, and the PDF still saves when a step fails.

```powershell
$feedbackUrl = ([uri](Resolve-Path -LiteralPath 'demo/feedback.html').Path).AbsoluteUri
npm.cmd run replay -- 'demo/feedback-journey.json' --url $feedbackUrl --pdf 'feedback-report.pdf'
```

If the filename exists, the command adds a number and prints the saved path. Use `--json` together with `--pdf` to keep the machine-readable report as well. The PDF is generated locally and needs no AI key.

To include AI feedback on the first failure, add `--explain` and choose a provider you have configured. For the built Radix slider example in PowerShell:

```powershell
$sliderUrl = ([uri](Resolve-Path -LiteralPath 'examples/radix-slider/dist/index.html').Path).AbsoluteUri
npm.cmd run replay -- 'examples/radix-slider/home.json' --url $sliderUrl --pdf 'slider-report.pdf' --explain --provider groq
```

The report adds what happened, where to look, a proposed change, and how to verify it. It also includes example code to adapt when the replay evidence supports one. Only the text excerpt from the failed replay is sent to the provider. The screenshots stay in the local PDF. Passing replays skip the request, and an API error leaves the screenshots and browser verdict in the report.

## Explain a failed replay with AI

`npm run explain` takes a saved JSON report and returns a plain-language summary, one place to look, and a suggested Playwright assertion. The request to your AI provider contains the failed step and up to three previous steps, including the key presses and expected and actual text. The browser test determines the verdict.

For example, once the Radix slider example is installed and built, save the failing Home replay from PowerShell:

```powershell
$sliderUrl = ([uri](Resolve-Path -LiteralPath 'examples/radix-slider/dist/index.html').Path).AbsoluteUri
$replayReport = Join-Path ([System.IO.Path]::GetTempPath()) 'keyboard-replay-report.json'
npm.cmd --silent run replay -- 'examples/radix-slider/home.json' --url $sliderUrl --json |
  Set-Content -LiteralPath $replayReport -Encoding utf8
```

With a [Groq API key](https://console.groq.com/keys), load it in the same PowerShell session and run the explanation:

```powershell
$key = Read-Host 'Groq API key' -AsSecureString
$env:GROQ_API_KEY = [System.Net.NetworkCredential]::new('', $key).Password
npm.cmd run explain -- $replayReport --provider groq
```

Groq uses `openai/gpt-oss-20b` by default. Set `GROQ_MODEL` to choose another Groq Responses API model that supports structured outputs. [Groq Responses API](https://console.groq.com/docs/responses-api)

For OpenAI, set `OPENAI_API_KEY` in the same PowerShell session:

```powershell
$key = Read-Host 'OpenAI API key' -AsSecureString
$env:OPENAI_API_KEY = [System.Net.NetworkCredential]::new('', $key).Password
npm.cmd run explain -- $replayReport --provider openai
```

OpenAI uses `gpt-5-mini` by default. Set `OPENAI_MODEL` to use another compatible model. If you leave out `--provider`, the command chooses Groq when `GROQ_API_KEY` is set and OpenAI otherwise. Passing reports return without making an API call. [OpenAI model capabilities](https://developers.openai.com/api/docs/models/gpt-5-mini)

## Run the first lesson

From this directory, using Node.js 20 or later:

```sh
npm ci
npx playwright install chromium
npm test
npm run report
```

In Windows PowerShell, use `npm.cmd` and `npx.cmd` if PowerShell blocks the script versions of those commands.

The report opens locally. Select either Settings replay test and open its **Keyboard Replay** attachment to see the key, expected focus, and actual focus for each step. The intentional bug is covered by a test that passes only if replay detects it.

## Run the checks on GitHub

The [Keyboard check workflow](.github/workflows/keyboard-check.yml) runs on pushes to `main` and on pull requests that target `main`. It prepares Node.js and Chromium, runs the browser tests, and replays the saved Feedback example against its page. A replay mismatch makes the job fail, and the job log shows the expected and actual focus. After pushing the project to GitHub, look for **Keyboard check** in the repository's **Actions** tab.

## Reproduce a reported Radix bug

The [Radix example](examples/radix-focus/fixture.jsx) puts a dropdown inside a dialog and runs the [same keyboard journey](examples/radix-focus/journey.json) with two versions of Radix Select. Dialog stays at `1.0.4`. With Select `1.2.1`, pressing Enter to open the dropdown leaves focus on the Fruit control. With Select `1.2.2`, focus moves to Apple, the arrow key reaches Banana, and Escape closes the dialog. The fixture reproduces the keyboard behaviour described in the report using a small local page. [Radix issue #2275](https://github.com/radix-ui/primitives/issues/2275)

With Node.js 24 and the browser setup above, run the following from this directory:

```sh
npm ci --prefix examples/radix-focus
npm run example:radix
```

This command succeeds if the old version shows the expected failure and the updated version passes the complete journey. The optional example pins the historical dependencies in its own package so the core project can still be installed and tested independently.

## Check the reported Radix slider bug

The [price-range example](examples/radix-slider/fixture.jsx) pins Radix Slider `1.6.1` and starts with Minimum at `20` and Maximum at `80`. The two saved journeys check both focus and the slider values. On the published release, **Home** from Maximum produces `0–80` and **End** from Minimum produces `20–100`. Applying the proposed change to the two keyboard handlers produces `0–20` and `80–100`, respectively. This example allows the handles to cross, so focus follows the moved handle to its new position. [Radix issue #4280](https://github.com/radix-ui/primitives/issues/4280) · [Proposed fix at revision `9cfee78`](https://github.com/radix-ui/primitives/pull/4281/commits/9cfee783f721123a79aca7a7b4f388f3f2a5cb09)

With Node.js 24 and Chromium installed, set up the example and run the comparison from the project directory:

```sh
npm ci --prefix examples/radix-slider
npm run example:radix-slider
```

The demo builds both versions from the pinned package and applies the two proposed edits to the comparison bundle. It reports the expected and actual values for both journeys. The command succeeds when the two journeys fail on the published package and pass with the proposed fix.

To replay each file against the published version individually, use PowerShell:

```powershell
npm.cmd run build:radix-slider
$sliderUrl = ([uri](Resolve-Path -LiteralPath 'examples/radix-slider/dist/index.html').Path).AbsoluteUri
npm.cmd run replay -- 'examples/radix-slider/home.json' --url $sliderUrl
npm.cmd run replay -- 'examples/radix-slider/end.json' --url $sliderUrl
```

Both replays should report `CHANGED` on the last key and exit with code `1` on the pinned release. The `sliderValues` field in [home.json](examples/radix-slider/home.json) lists the expected values by control name. You can add it to any replay step that needs to check native range inputs or controls that expose `aria-valuenow`. To see the result yourself, open the built `examples/radix-slider/dist/index.html` in Chromium, press Tab twice, then press Home.

## Follow the code

1. [The demo page](demo/settings.html) has a Settings button and a native dialog. On the working page, the browser returns focus to Settings when the dialog closes. The `?broken` version simulates a change that clears focus after Escape.
2. [The test](tests/settings.spec.ts) describes the three steps as data. After **Tab**, focus should be on Settings. After **Enter**, it should be on Close. After **Escape**, it should be back on Settings.
3. [The replay function](src/replay.ts) presses each key with Playwright and checks the current focus. It stops at the first mismatch so you can see exactly where to start investigating.

`await` means the function waits for that browser operation to finish before continuing. Each focus check uses a role and a name, such as `button` and `Settings`. This describes the control a person interacts with and keeps the journey readable.

## Try a one-line experiment

In [the test](tests/settings.spec.ts), change the expected name on the **Escape** step from `Settings` to `Help`, then run `npm test`. Open the working-dialog test in the report and compare the expected and actual focus. Change the name back to `Settings` and the suite should pass again.

## Prototype scope

The record and replay commands open a custom URL in Chromium and start from the focus state of the newly loaded page. Saved journeys support common named controls including buttons, links, search fields, checkboxes, sliders, and tabs. Replay gives focus up to 750 milliseconds to reach each expected target. Capturing typed input, full page transitions, and frames are future work.
