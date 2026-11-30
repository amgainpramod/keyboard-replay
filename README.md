# Keyboard Replay

Keyboard Replay is a small Playwright prototype that replays a keyboard journey and reports the first step where focus goes somewhere unexpected.

## Record your own steps

Open [the demo page](demo/settings.html) on the working version. Select **Record**, then press **Tab**, **Enter**, and **Esc**. The list shows where focus landed after each key. Select **Stop recording**, then **Save recording**. Your browser downloads `keyboard-journey.json`, which stores each key and its focus target.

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

## Follow the code

1. [The demo page](demo/settings.html) has a Settings button and a native dialog. On the working page, the browser returns focus to Settings when the dialog closes. The `?broken` version simulates a change that clears focus after Escape.
2. [The test](tests/settings.spec.ts) describes the three steps as data. After **Tab**, focus should be on Settings. After **Enter**, it should be on Close. After **Escape**, it should be back on Settings.
3. [The replay function](src/replay.ts) presses each key with Playwright and checks the current focus. It stops at the first mismatch so you can see exactly where to start investigating.

`await` means the function waits for that browser operation to finish before continuing. Each focus check uses a role and a name, such as `button` and `Settings`. This describes the control a person interacts with and keeps the journey readable.

## Try a one-line experiment

In [the test](tests/settings.spec.ts), change the expected name on the **Escape** step from `Settings` to `Help`, then run `npm test`. Open the working-dialog test in the report and compare the expected and actual focus. Change the name back to `Settings` and the suite should pass again.

## Prototype scope

Both demos share the same recorder. The replay command can open a custom URL in Chromium and starts from the focus state of the newly loaded page. Saved journeys support buttons, links, headings, and steps with no focused control. Replay checks focus immediately after each key. Recording outside the demo pages, asynchronous focus changes, frame handling, and an AI explanation are future work.
