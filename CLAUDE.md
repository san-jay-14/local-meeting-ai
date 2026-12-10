# meeting-memory

Local-first browser meeting notetaker. It records and transcribes meetings, keeps a searchable archive, and writes summaries, all on the user's own machine. Nothing leaves the device after the one-time model download.

## Stack
React + TypeScript + Vite, static hosting only. No backend, no Next.js. Inference and storage run in Web Workers. The UI thread only renders.

## I am learning this as I build
The owner is a CS undergrad who is new to AI and audio. He does not want to write code. You write all of it, including lab/ experiments and src/lib/wer.ts. After you create or change any file:
1. Show the code.
2. Explain it line by line (or block by block for boilerplate), in simple words, as if to a smart beginner who knows React and TypeScript but nothing about audio or ML.
3. Give one small concrete example for every non-obvious line, with real numbers. Example: "16000 samples per second means 1 second of audio is an array of 16000 numbers."
4. Define each new term the first time it appears (sample rate, RTF, quantization, WER, worker) in one sentence.
5. End with "If you only remember one thing from this file: ..."

When I ask "why", answer with an example, not more code.
Do not write notes/phase-N.md. Skip anything I did not ask for.

## Working rules
- Do only what is asked. Minimal code, no extra abstractions, no speculative features.
- One step at a time. Stop after each step and wait.
- Do not add dependencies without saying what each does and why it is needed.
- Never add network calls to third-party hosts. Model weights are fetched once and cached.

## Layout
- lab/ throwaway experiments, one page per concept
- fixtures/ test recordings and hand-corrected reference transcripts
- notes/ the owner's notes (leave alone)
- public/models/ self-hosted model weights
- src/audio, src/workers, src/lib, src/app

## Current phase
Phase 0: models. Gate: a 90 minute file finishes with RTF comfortably below 1 and the tab stays alive.
