# History of meeting-memory

The running story of this project: what we did, what broke, what we decided, and where we changed direction. Written as it happens, so nothing is reconstructed from memory later. Numbers here are only ones that were actually measured. Newest entries go at the bottom of the log.

## The one-paragraph version (update as the story grows)
A CS undergrad who knows React but not AI or audio set out to build a local-first meeting notetaker that runs entirely in the browser: it records, transcribes, searches and summarizes meetings with nothing leaving the machine. He does not write the code. Claude writes all of it and explains every file in beginner terms, and the plan is gated: each phase ends in a pass-or-fail test, and the first one decides whether the whole idea is feasible.

## Cast and rules of the game
- **Owner:** CS undergrad, new to AI and audio, drives everything from one chat by typing short commands (`next`, `status`, `why`, `simpler`, `redo`, `stuck`).
- **Claude Code:** writes all code, runs the checks, explains each file, keeps the plan honest.
- **The contract (CLAUDE.md):** do only the step asked; never weaken a failing check; never fail silently; no audio or model weights in git; no network calls to third-party hosts from `src/`.
- **The plan:** `docs/PLAYBOOK.md` (5 phases, gates at the end of each), `docs/DESIGN.md` (the design reference), `docs/RESULTS.md` (every measured number).

## Decisions so far (the "why" ledger)
| # | Decision | Why |
|---|---|---|
| D1 | Build it as a browser app with no backend | Desktop tools (Meetily, Hyprnote) already exist and capture system audio better. The open lane is zero-install plus privacy a visitor can check on screen. The design doc is honest that the browser constraint is the harder, more impressive build. |
| D2 | Treat Phase 0 as a go or no-go | The riskiest unknown is whether speech recognition keeps ahead of speech on a normal laptop. If it can't, the live view is dead, so that gets measured before any UI work. |
| D3 | COOP and COEP headers on both the dev and preview servers | Needed for `SharedArrayBuffer` and multithreaded WASM. Setting only the dev server would make isolation vanish in a production preview and look like a speed bug in the model code. |
| D4 | Header values written out twice in `vite.config.ts` instead of one shared constant | The step said "under both"; a shared constant would be an abstraction nobody asked for. |
| D5 | Keep the Vite template's extras (README, oxlint config, example App) | The owner said no extra changes. Nothing was removed or added beyond the list. |
| D6 | Leave `notes/` alone | CLAUDE.md calls it the owner's folder, even though the new playbook's folder list does not mention it. |
| D7 | WER normalizes with Unicode classes (`\p{L}`, `\p{N}`, `\p{M}`) | A plain ASCII cleanup erases Hindi entirely, and dropping `\p{M}` shreds it. The scoring has to work for Tamil and Hindi. |
| D8 | WER is not clamped at 1 | A model that rambles should score worse than "everything wrong". |
| D9 | The WER check script throws on failure instead of calling `process.exit` | The app's TypeScript config only loads Vite's types, so `process` would break `npm run build`. An uncaught throw still makes Node exit non-zero. |
| D10 | Claude sources the test audio itself from open archives | The owner said to take any audio, copyright aside, since it is test-only and never leaves the machine. We still chose public-domain or openly licensed items so rights are a non-issue. |
| D11 | Hindi chosen for the Tamil-or-Hindi fixture | A clean, verifiable Hindi source was found. A Tamil LibriVox reading is available if the owner prefers it. |
| D12 | `05-noisy` is real cafe noise mixed into clean speech by software | No recording of speech in a noisy room was available. It is a fair noise-robustness test but not the same thing, and it is labelled that way. |
| D13 | Work in progress is committed as "step X.Y (partial)" while the box stays unticked | The protocol only says to commit on a pass, but leaving a dirty tree for hours is worse. The box is ticked only when every check passes. |
| D14 | Push the nested `meeting-memory/` repo to the existing GitHub remote, as branch `main` | That repo holds the whole project history. Pushing the outer repo would only have recorded `meeting-memory/` as an opaque embedded repo and lost the commits. |

## Log

### Day 1, Dec 10, 2026

**Idea and design.** The design doc defines the product (live transcript, durable archive with search, click-to-play audio, a privacy proof panel), names the anti-goal (a transcript dump), and lists the risks. The two that decide everything are real-time throughput and GPU contention, and both are testable in Phase 0.

**Scaffold (first pass).** The project was first created from a short instruction list: Vite react-ts template, COOP and COEP on both servers, eight empty folders, `CLAUDE.md` moved in, one commit, dev server started.
- Tooling picked up by `npm create vite@latest`: create-vite 9.4.0, Vite 8.4.2, React 19, TypeScript 7.0.2, oxlint. These are recent major versions, so library APIs are verified against their docs and never guessed.
- Check: `curl -I` against the dev server showed both headers.
- Oddity: the folder where we started was already a git repo (with the design doc untracked), so `meeting-memory/` became a second, nested repo inside it. Deliberate, as instructed.

**Pivot 1: the plan arrived.** The owner added `PLAYBOOK.md`, `DESIGN.md` and a rewritten `CLAUDE.md` containing a "run protocol": type `next`, do the first unchecked step, run `[auto]` checks, hand over `[you]` checks, tick the box, commit. Step 0.1 (scaffold) already half existed, so it was reconciled instead of redone. Missing: `scripts/` and `docs/`, the docs moved in, `docs/RESULTS.md`, and the `.gitignore` rules for audio and model weights.
- Check results: `npm run build` exit 0; a Node script started the dev server on port 5199, fetched `/`, printed `same-origin` and `require-corp`, then stopped only that process by its id; all folders present; git clean after commit.
- Commit: `step 0.1: scaffold and headers`.
- Small bug in my own habit: the very first dev-server stop used a port lookup, and I created a stray log file next to the project. The log was deleted, and later checks spawn the server themselves so they own its process id.

**Step 0.2: the WER function.** A word error rate scorer: the fewest word swaps, deletions and insertions to turn the model's text into the correct text, divided by the correct text's length.
- Hand-traced example, "i like green tea" vs "i love tea": 1 substitution plus 1 deletion is 2 edits over 4 words, giving 0.5.
- The gotcha that shaped the code: on the Hindi test sentence, an ASCII-only cleanup returns an empty string, and a Unicode cleanup without combining marks returns `["म","घर","ज","रह","ह"]`. Only the version with `\p{M}` returns the five real words.
- Result: 7 of 7 table checks pass, build exits 0.
- Commit: `step 0.2: WER function`.

**Step 0.3: fixtures.** Deliverables: a fixtures README and `scripts/to-pcm.mjs`, which uses ffmpeg to write raw 16 kHz mono 32-bit float audio.
- The converter was tested on a synthetic 3-second 48 kHz stereo tone: 192,000 bytes out, exactly 3 × 16,000 × 4. Bad arguments and missing files both exit 1 with a visible message.
- The first `[auto]` check **failed honestly**: all six fixtures were missing. The step could not be ticked and we stopped to wait for recordings. Two partial commits record this.

**Pivot 2: Claude gets the audio instead of the owner.** The owner said Claude should take any audio itself, since it is test-only. We searched archive.org and used LibriVox (public domain), an NPTEL IIT Guwahati lecture for the Indian accent, a Hindi LibriVox story, a US Navy oral-history interview as the two-person recording, and a cafe-ambience recording for noise. To avoid downloading whole files, ffmpeg read 5-minute slices straight from the URLs.

**Bug: a download died halfway and produced a file that looked valid.** The 65-minute chapter was cut off by a connection reset (curl error 56) at 25.7 MB of 31.3 MB. The joined 90-minute file came out at **5,007 s, below the 5,400 s minimum**, and the duration check caught it. Resuming the download completed the file (31,254,215 bytes), a full decode showed zero errors, and the rebuilt file is **5,706.8 s (95.1 min)**. Lesson recorded: always verify duration after downloading, because an interrupted MP3 can still decode and just come out short.

**Harmless noise in the logs:** "Incorrect BOM value" (oddly formatted ID3 tags in two source files) and "non monotonically increasing dts" warnings at the join seam. A full decode of the joined file showed no errors.

**Measured so far**
- `long-90min.mp3` as raw PCM: 365,231,264 bytes (365.2 MB), equal to 5,706.7 s of audio at 16,000 samples per second × 4 bytes. This is the number that justifies converting once outside the browser instead of decoding 90 minutes in the page.
- Converting that file with ffmpeg took about 3 seconds.
- No speech-recognition numbers exist yet. WER, RTF and memory all start in step 0.4 and later.

**Step 0.3 closed.** The owner listened to about 10 seconds of each fixture and confirmed all six are the right kind of audio. The box is ticked and the numbers are in `docs/RESULTS.md`. The step took one failed check, one resumed download and one change of who sources the audio, and ended with every check passing.

**First push to GitHub.** The owner asked to push everything. The remote (`san-jay-14/local-meeting-ai`) was empty and public, and belonged to the outer folder's repo, while the real project history lives in the nested `meeting-memory/` repo. Decision: push the nested repo's history to that remote (D14). Its default branch name was `master`, so it was renamed to `main`. Before pushing we checked what would go public: 38 tracked files, no audio or model weights, and commits authored with the GitHub noreply address, so no personal email. The outer folder's untracked copy of the original design doc was not pushed (it duplicates `docs/DESIGN.md`).

**Where we are:** steps 0.1, 0.2 and 0.3 are done. Next: step 0.4, lab pages for audio basics and for why heavy work belongs in a worker. That is the first step that touches the browser and the first real speech-recognition run.

## Open questions
- ~~Are the six fixtures the right kind of audio?~~ Yes, confirmed by the owner (step 0.3).
- Can the owner correct Hindi by ear for step 0.10, or should the fixture switch to Tamil?
- Is `04-two-person` too one-sided to test speaker separation later?

## Story hooks (the arc so far, for the write-up)
- **Constraint as the point:** choosing the harder browser-only build on purpose, because it is the one that proves something.
- **The honest failure:** the first checks of step 0.3 failed and the step was not ticked. The 90-minute file came out too short and the check caught it.
- **A bug that hides in plain sight:** a half-downloaded MP3 that still plays.
- **Why Hindi broke naive code:** one regex flag separates a scorer that works on Hindi from one that erases it.
- **A non-coder driving an ML project from one chat,** with gates that stop the plan if the numbers say so.

## How to add an entry
At the end of each step, append under the current day: what was done, what broke and how it was found, what was decided and why (add a row to the ledger), any pivot, and the measured numbers. Record failures as plainly as successes.
