# meeting-memory

Local-first browser meeting notetaker. It records and transcribes meetings, keeps a searchable archive, and writes summaries, all on the user's own machine. Nothing leaves the device after the one-time model download.

Design reference: docs/DESIGN.md. Step-by-step build: docs/PLAYBOOK.md. Measured numbers: docs/RESULTS.md.

## Stack
React + TypeScript + Vite, static hosting only. No backend, no Next.js. Inference and storage run in Web Workers. The UI thread only renders.

Host machine is Windows. Prefer Node scripts (.mjs / .ts) over bash-only commands. Quote paths. Do not assume ffmpeg, curl or bash exist: check first.

## How we work: the run protocol
The owner drives the whole project from this chat by typing short commands. He does not want to write code and does not want to juggle other tools.

When he types **next**:
1. Open docs/PLAYBOOK.md. Find the first step whose box is unchecked. Say in one line which step it is.
2. If the step's deliverable already exists and passes its checks, tick it, say so, and move on. Do not redo it.
3. Read the DESIGN.md sections the step names. Before using any library API, read its README or docs (node_modules or the web). Never guess a function name, option name, model id or URL. If you cannot verify one, say so and ask.
4. Do only that step. Nothing extra.
5. Show the code, then explain it (see "Explaining"). 
6. Run every [auto] check yourself and show the real output. For every [you] check, tell the owner exactly what to do (under 5 minutes) and what to report back, then wait.
7. All checks pass: tick the box in PLAYBOOK.md, add any measured numbers to docs/RESULTS.md, update docs/history.md (what was done, bugs, decisions, pivots, measured numbers; record failures as plainly as successes), commit as `step X.Y: <title>`. Say "Step X.Y done. Type next."
8. A check fails: fix it, at most twice. Then explain honestly what is wrong and what the options are, with one recommendation. Never tick a failing step. Never weaken, delete or skip a check to make it pass.
9. Last step of a phase is the gate. If the gate fails, STOP. Do not start the next phase. Report the numbers and recommend one way forward.

Other commands:
- **status**: show the PLAYBOOK checklist (done, current, remaining) and the latest numbers in RESULTS.md.
- **why <thing>**: explain with a small concrete example, no new code.
- **simpler**: re-explain the last thing in simpler words with a different example.
- **redo**: redo the current step from scratch.
- **stuck**: stop guessing. State what you know, what you tried, what you have not tried, and your single best next move.

## Explaining
The owner is a CS undergrad who knows React, TypeScript and Node but is new to AI and audio. After you create or change any file:
1. Show the code.
2. Explain it line by line (block by block for boilerplate) in simple words.
3. Give one small concrete example with real numbers for every non-obvious line. Example: "16000 samples per second means 1 second of audio is an array of 16000 numbers."
4. Define each new term the first time it appears (sample rate, RTF, quantization, WER, worker, VAD, embedding) in one sentence.
5. End with "If you only remember one thing from this file: ..."
Also say, in one line each, what the checks proved and what they did not.

## Rules
- Minimal code. No extra abstractions, no speculative features, no dependencies without saying what each does and why.
- Never add network calls to third-party hosts in src/. During phases 0 to 3, model weights may download from Hugging Face or the library's CDN. Record every host used in docs/RESULTS.md. Phase 4 removes them.
- Never commit audio or model weights. fixtures/*.wav, *.mp3, *.m4a, *.webm, *.f32 and public/models/ are git-ignored. Reference transcripts (*.ref.txt) are committed.
- Never fail silently. Storage or capture problems must show a visible error.
- Stop only processes you started (dev servers), by process id.
- Do not write the owner's notes or edit PLAYBOOK.md except to tick boxes and fix a factual error you can prove.
- Lab pages in lab/ are dev-only and show a PASS or FAIL line on the page itself.

## Layout
lab/ experiments (one folder per concept, each with index.html), fixtures/ test recordings and reference transcripts, scripts/ Node helper scripts, docs/ design, playbook, results, public/models/ self-hosted weights (phase 4), src/audio, src/workers, src/lib, src/app.
