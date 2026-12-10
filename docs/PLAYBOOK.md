# Playbook: meeting-memory

Type `next` in Claude Code. It does the first unchecked step, explains it, runs the checks, and ticks the box. Rules and commands are in CLAUDE.md. Design reference is DESIGN.md.

**Check types**
- **[auto]** Claude Code runs it and shows real output.
- **[you]** you do it (about 5 minutes) and tell Claude Code what you saw.

**Thresholds** marked "(my call)" are judgement calls, not measured facts. Change them if your numbers say so.

**Estimated time:** about nine full-time weeks. Estimate only; Phase 0 results decide whether to continue.

---

## Progress

### Phase 0: Models (go or no-go)
- [x] 0.1 Scaffold and headers
- [x] 0.2 WER function
- [ ] 0.3 Fixtures
- [ ] 0.4 Labs 01 and 02: audio basics, and why workers
- [ ] 0.5 RPC wrapper
- [ ] 0.6 ASR worker with Whisper
- [ ] 0.7 Model registry
- [ ] 0.8 Parakeet engine
- [ ] 0.9 Spike page (file to text)
- [ ] 0.10 Draft and correct reference transcripts
- [ ] 0.11 Lab 03: compare models, devices, quantization
- [ ] 0.12 Mic mode
- [ ] 0.13 Gate: 90-minute spike

### Phase 1: Capture
- [ ] 1.1 Lab 04: VAD
- [ ] 1.2 Lab 05: AudioWorklet level meter
- [ ] 1.3 Lab 06: tab audio
- [ ] 1.4 Resampler and ring buffer
- [ ] 1.5 Capture and preflight
- [ ] 1.6 VAD segmenter
- [ ] 1.7 Recorder to OPFS
- [ ] 1.8 Live page
- [ ] 1.9 Gate: kill the tab mid-call

### Phase 2: Archive
- [ ] 2.1 Lab 07: SQLite in OPFS
- [ ] 2.2 Lab 08: full-text search
- [ ] 2.3 Lab 09: embeddings
- [ ] 2.4 Database worker
- [ ] 2.5 Move transcripts into SQLite
- [ ] 2.6 Chunking and embedding worker
- [ ] 2.7 Hybrid search
- [ ] 2.8 Import page
- [ ] 2.9 Archive and meeting pages
- [ ] 2.10 Folder mirror and storage settings
- [ ] 2.11 Gate: 20 meetings, fast search, click to play

### Phase 3: Summaries
- [ ] 3.1 Lab 10: speaker turns
- [ ] 3.2 Lab 11: voiceprints
- [ ] 3.3 Diarization worker and clustering
- [ ] 3.4 Re-cluster scheduler and speaker UI
- [ ] 3.5 Lab 12 and LLM worker
- [ ] 3.6 Summaries with grounded action items
- [ ] 3.7 Ask across meetings
- [ ] 3.8 Gate: every action item is supported

### Phase 4: Proof
- [ ] 4.1 Self-host model weights
- [ ] 4.2 Strict CSP
- [ ] 4.3 Service worker and offline
- [ ] 4.4 Proof panel
- [ ] 4.5 Tiers and benchmark
- [ ] 4.6 Landing page and write-ups
- [ ] 4.7 Gate: clean profile, network off

---

# Phase 0: Models

Goal: find out whether on-device speech recognition is fast and accurate enough on your machine. If not, the project changes before you invest weeks.

## 0.1 Scaffold and headers
**Do**
- If `meeting-memory/` does not exist, run `npm create vite@latest meeting-memory -- --template react-ts` and `npm install`. If it exists, inspect it and fix only what differs from this step.
- In `vite.config.ts`, under both `server.headers` and `preview.headers`, set `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`.
- Create folders with a `.gitkeep`: `lab`, `fixtures`, `scripts`, `docs`, `public/models`, `src/audio`, `src/workers`, `src/lib`, `src/app`.
- Put `CLAUDE.md` at the repo root and `PLAYBOOK.md`, `DESIGN.md` in `docs/` (they were dropped next to the repo; move them in). Create `docs/RESULTS.md` with a title and empty sections: Hosts used, WER, Speed, Memory, Decisions.
- `.gitignore`: add `fixtures/*.wav`, `*.mp3`, `*.m4a`, `*.webm`, `*.f32`, `public/models/`.
- `git init` if needed and commit.
**Explain focus:** what COOP and COEP are, what breaks without them (SharedArrayBuffer, multithreaded WASM), why both dev and preview servers get them.
**Checks**
- [auto] `npm run build` exits 0.
- [auto] Start the dev server in the background, request `/` with Node's `fetch`, print the two header values, stop only that server. Both headers must be present.
- [auto] `git status` is clean and the folders exist.

## 0.2 WER function
**Do**
- `src/lib/wer.ts` exports `wer(reference: string, hypothesis: string): number`: word error rate = (substitutions + deletions + insertions) / reference word count.
- Normalize first: lowercase; replace every character that is not a letter, number or combining mark with a space; collapse spaces; trim; split. Use Unicode-aware matching (`/u` with `\p{L}`, `\p{N}`, `\p{M}`) so Hindi and Tamil are not erased.
- Word-level Levenshtein with a dynamic-programming table. Empty reference: return 0 if hypothesis is also empty, else 1. Do not clamp above 1.
- `src/lib/wer.check.ts` runs the pairs below and exits non-zero on any mismatch (tolerance 1e-9). No test framework.
**Explain focus:** edit distance drawn as the real table for "i like green tea" vs "i love tea"; why divide by reference length; why WER can exceed 1; the Unicode gotcha.
**Checks**
- [auto] Run the check script with Node (Node 24 runs `.ts` directly; on older Node use `--experimental-strip-types`, else `npx tsx` once and say so).
| reference | hypothesis | expected |
|---|---|---|
| the cat sat on the mat | the cat sat on the mat | 0 |
| the cat sat | the cat sat down | 1/3 |
| i like green tea | i love tea | 0.5 |
| Hello, World! | hello world | 0 |
| मैं घर जा रहा हूँ | मैं घर जा रहा हूं | 0.2 |
| (empty) | (empty) | 0 |
| (empty) | hi | 1 |

## 0.3 Fixtures
**Do**
- Create `fixtures/README.md` listing the files below and how to produce each. Do not generate audio.
- You add the files (any of wav, mp3, m4a, webm). Use only audio you recorded or have the right to use. Never commit it.
  - `01-clear-en`: clear English speech, 2 min or more
  - `02-indian-en`: Indian-accent English, 2 min or more
  - `03-ta-or-hi`: Tamil or Hindi, 2 min or more
  - `04-two-person`: a real two-speaker conversation, 3 min or more
  - `05-noisy`: speech in a noisy room, 2 min or more
  - `long-90min`: any speech, 90 minutes or more (several files joined is fine)
- Check whether `ffmpeg` and `ffprobe` exist. If not, tell the owner the one-line Windows install (`winget install Gyan.FFmpeg`) and wait.
- `scripts/to-pcm.mjs <input>`: uses ffmpeg to write a 16 kHz mono 32-bit float little-endian raw file next to the input (`.f32`). Needed later because decoding 90 minutes in one go is too big (5,400 s x 16,000 x 4 B = about 345 MB mono, double for stereo).
**Checks**
- [auto] List every fixture with duration (ffprobe) and flag any under its minimum.
- [auto] Confirm audio files are git-ignored (`git check-ignore`).
- [you] Play each file for 10 seconds and confirm it is the right kind of audio.

## 0.4 Labs 01 and 02: audio basics, and why workers
**Do**
- `lab/01-pcm/`: pick a fixture, `decodeAudioData`, resample to 16 kHz mono with `OfflineAudioContext`, show original sample rate, channels, length in samples and seconds, then the 16 kHz length, and draw the waveform on a canvas. Page prints PASS if the 16 kHz length equals duration x 16,000 within 1%.
- `lab/02-main-thread/`: run a tiny Whisper (current Whisper-tiny ONNX checkpoint from the Transformers.js docs; verify the id) on the main thread, with a CSS spinner and a frame counter. Report seconds taken and the longest gap between frames.
**Explain focus:** sample rate, mono, Float32, why models want 16 kHz; why the spinner froze.
**Checks**
- [auto] `npx tsc --noEmit` passes.
- [you] Open `/lab/01-pcm/`, choose fixture 01. Report the PASS line and the original sample rate.
- [you] Open `/lab/02-main-thread/`, run it. Report: did the spinner freeze, the longest frame gap, total seconds, and the first sentence of the transcript.

## 0.5 RPC wrapper
**Do**
- `src/lib/rpc.ts`: a small typed request/response layer over `postMessage` (works with any MessagePort-like object): `call(method, args, transfer?)`, unique request ids, errors propagate with message, progress events supported.
- `src/lib/rpc.check.ts` runs it with Node's `MessageChannel`.
**Explain focus:** why ids are needed when calls overlap; what "transfer" does to a big array.
**Checks**
- [auto] Check script passes: echo works; an error thrown in the handler rejects the caller; three concurrent calls with different delays each get their own answer; a transferred ArrayBuffer is detached on the sender.

## 0.6 ASR worker with Whisper
**Do**
- `src/workers/asr.worker.ts` using the RPC layer: `load(modelId, device)` with download progress events, and `transcribe(samples: Float32Array) => { text, words, ms }`. Whisper through Transformers.js (`@huggingface/transformers`), device `webgpu` or `wasm`, with word timestamps if the library supports them for the chosen model (read the docs; say if not).
- Device fallback: if WebGPU is requested but unavailable, report it clearly; do not silently switch.
**Explain focus:** what a pipeline is, what quantized weights are, what the worker thread buys.
**Checks**
- [auto] `npx tsc --noEmit` passes.
- [you] Skipped until 0.9 gives a page to test with; Claude Code must say so and not claim the worker works yet. Tick this box only after 0.9's checks pass, and note it.

## 0.7 Model registry
**Do**
- `src/lib/models.ts`: array of `{ id, label, engine: 'whisper' | 'parakeet', languages, downloadMB | null, preferredDevice, notes }` and `pickModel(lang)`: Tamil (`ta`) and Hindi (`hi`) go to Whisper; English and the other languages Parakeet supports go to Parakeet; unknown languages go to multilingual Whisper. Fill `downloadMB` from the real repo file sizes or set null and say so. Never invent a size.
- `src/lib/models.check.ts`.
**Checks**
- [auto] `pickModel('ta')` and `pickModel('hi')` return Whisper; `pickModel('en')` returns Parakeet; `pickModel('xx')` returns multilingual Whisper.

## 0.8 Parakeet engine
**Do**
- Add `engine: 'parakeet'` to `asr.worker.ts` behind the same `load` and `transcribe` interface. Use `parakeet.js` (by ysdede; see its GitHub README and the demo at huggingface.co/spaces/ysdede/parakeet.js-demo). Read its README first: package name, API, supported backends, COOP/COEP needs. Use its long-audio helper only if the README documents it.
- If it cannot run on this machine (no WebGPU, memory), report that precisely instead of faking it.
**Checks**
- [auto] `npx tsc --noEmit` passes.
- [you] Verified in 0.9.

## 0.9 Spike page: file to text
**Do**
- Move the decode and resample code from lab 01 into `src/audio/decode.ts` (reuse, do not copy).
- `src/app/SpikePage.tsx` (simple, no router needed; replace App content): drop a fixture, choose engine, device and model, show download progress, run, show text, seconds taken and RTF (processing time divided by audio length), and the first 5 words with timestamps.
**Explain focus:** what RTF means with numbers (RTF 0.25 means 1 minute of audio takes 15 seconds).
**Checks**
- [auto] `npm run build` exits 0.
- [you] Drop fixture 01 with Whisper on `wasm`, then on `webgpu`. Report text quality (good, ok, bad), seconds, RTF for each.
- [you] Same with Parakeet. Report, or the exact error.
- This also settles 0.6 and 0.8: tick them if these work.

## 0.10 Draft and correct reference transcripts
**Do**
- Add a "Draft first 2 minutes" button to SpikePage that transcribes the first 120 s of the loaded fixture and downloads `<name>.draft.txt`.
- You save each draft into `fixtures/` as `<name>.ref.txt` and correct it by ear (punctuation and case do not matter). Do this for fixtures 01 to 05. For 03, use Whisper and expect many errors; correcting them is the point. About an hour of work.
**Checks**
- [auto] All five `.ref.txt` exist, each with at least 150 words (two minutes of speech is about 250).
- [you] Confirm you corrected them, not just renamed the drafts.

## 0.11 Lab 03: compare models, devices, quantization
**Do**
- `lab/03-compare/`: for each fixture's first 2 minutes, run every available combination (engine, model size, device, quantization where selectable) and record seconds, RTF and WER against the `.ref.txt`. Show a table and a "Copy as markdown" button.
- You paste the markdown into Claude Code; Claude Code writes it into `docs/RESULTS.md` (WER and Speed sections), names the best model per fixture, and flags surprises (WER above 0.4, RTF above 0.5, Parakeet worse than Whisper, etc.).
**Explain focus:** read the table with the owner: what moved when device or quantization changed, and why.
**Checks**
- [you] Run it and paste the table.
- [auto] RESULTS.md updated; every number in it appears in the pasted table.

## 0.12 Mic mode
**Do**
- Mic button in SpikePage: capture with `getUserMedia`, resample to 16 kHz, send 10-second chunks to the worker, append text as chunks finish. Keep the spinner visible.
**Checks**
- [you] Read 30 seconds of any text aloud. Report: did the text appear after each chunk, did the spinner keep moving, how long after you stopped did the last chunk finish.

## 0.13 GATE: 90-minute spike
**Do**
- `scripts/to-pcm.mjs` the `long-90min` fixture to `.f32`. SpikePage reads it in 30-second slices with `File.slice` (never decode all 90 minutes at once), sends each slice to the worker, and logs per chunk: index, audio seconds, processing seconds, RTF, JS heap MB (`performance.memory`, Chrome only). Show overall RTF and a "Download CSV" button.
**Explain focus:** why slicing; why memory per chunk should stay flat.
**Gate (my call)**
- Completes all chunks without the tab crashing.
- Overall RTF at most 0.5 is comfortable. 0.5 to 1.0 is borderline. Above 1.0 fails.
- Heap at the last 10% of chunks is within 25% of the first 10%.
**Checks**
- [you] Run it with Chrome's Task Manager (Shift+Esc) open. Report overall RTF, the Task Manager memory value at the start and end, and whether the tab survived. Paste the CSV.
- [auto] Claude Code reads the CSV, computes the gate numbers itself, writes them to RESULTS.md, and states PASS, BORDERLINE or FAIL.
- If BORDERLINE or FAIL: STOP. Report the numbers and recommend one change (smaller model, different device, drop Parakeet, drop live mode and ship import-only). Do not start Phase 1 until the owner decides.

---

# Phase 1: Capture

Goal: turn live audio into committed text without losing audio. Read DESIGN.md sections "Audio capture" and "Streaming pipeline" before 1.4.

## 1.1 Lab 04: VAD
**Do**
- `lab/04-vad/` with `@ricky0123/vad-web` (verify the package name and options in its README; use its offline/non-real-time mode on fixtures if it has one, else the live mic). Log speech start and end with timestamps. Sliders for the start threshold, end threshold and minimum speech length (use the library's real option names).
**Explain focus:** what a VAD outputs (a speech probability per short frame) and what each setting trades.
**Checks**
- [you] On `05-noisy`, run three settings (loose, default, strict). Report segment counts and what got cut or falsely triggered. Claude Code explains the tradeoff using those numbers and records a default in RESULTS.md Decisions.

## 1.2 Lab 05: AudioWorklet level meter
**Do**
- `lab/05-worklet/`: a worklet that computes loudness per block and posts it with a block counter; a level meter on the page; a "Block UI for 2 s" button (busy loop).
**Explain focus:** audio thread vs main thread; what happens to the counter during the block.
**Checks**
- [you] Speak: meter moves. Stay quiet: near zero. Press Block UI. Report the page's PASS or FAIL line (PASS means the block counter had no gap).

## 1.3 Lab 06: tab audio
**Do**
- `lab/06-tab-audio/`: `getDisplayMedia` with audio, show video and audio track counts, a level meter, and a plain error line when there is no audio track.
**Checks**
- [you] Share a YouTube tab with "Share tab audio" ticked: meter moves. Repeat with it unticked: page says no audio track. Try sharing a window and the entire screen. Report exactly what Chrome offered and what the page said each time. Claude Code records this in RESULTS.md.

## 1.4 Resampler and ring buffer
**Do**
- `src/audio/resample.ts`: pure function (`input`, `inRate`, `outRate`, returns Float32Array) with downmix helper. Linear interpolation is enough for speech; say why and what it costs.
- `src/audio/ring.ts`: pure SharedArrayBuffer ring buffer (Float32 data plus Atomics-guarded read and write indices), with `write`, `read`, overflow counter.
- `src/audio/resample.worklet.ts`: calls those functions, writes into the ring buffer.
**Explain focus:** why a ring buffer; what happens on overflow; why Atomics.
**Checks**
- [auto] Check script: a 1-second 440 Hz sine at 48,000 Hz resamples to 16,000 samples (plus or minus 1) and the 440 Hz tone is still the strongest of 440, 1000 and 3000 Hz (Goertzel or simple DFT).
- [auto] Ring checks: write 10, read 10 returns the same values in order; wrap-around keeps order; writing more than capacity increments the overflow counter and never corrupts earlier unread data in a way the check can detect (state the exact policy: drop newest or oldest).
- [auto] `npm run build` exits 0 (worklet bundles).

## 1.5 Capture and preflight
**Do**
- `src/audio/capture.ts`: `startCapture({ mic, tab }) => { stop(), levels }`. Mic constraints per DESIGN.md. When `tab` is requested, it checks that the stream has an audio track and a non-zero level within 3 seconds, else rejects with a typed `NoTabAudioError`. Permission denied has its own typed error.
- `src/app/PreflightPage.tsx`: mic meter, tab picker, tab meter, status, "Start" enabled only when green.
**Checks**
- [you] Mic only works. Tab with audio works. Tab without audio ticked: clear message within 3 seconds. Deny the mic permission: clear message, no crash. Report each.

## 1.6 VAD segmenter
**Do**
- `src/audio/segmenter.ts`: pure function over a stream of speech-probability frames (testable without audio) producing segments with `startMs`, `endMs`; hard cap about 25 s with about 1 s overlap (my call); drops blips shorter than the minimum speech length.
- `src/audio/vad.ts`: wraps the Silero VAD library, one instance per channel, emits `{ channel, startMs, endMs, samples }`.
**Checks**
- [auto] Segmenter checks with synthetic probabilities: 60 s of continuous speech gives segments each at most 25 s with overlap; pure silence gives none; a 100 ms blip is dropped; two speech bursts separated by a long pause give two segments.
- [you] Speak with pauses for 30 s. Report how many segments the page logged versus how many sentences you spoke.

## 1.7 Recorder to OPFS
**Do**
- `src/audio/recorder.ts`: `MediaRecorder` per stream (Opus), a chunk every few seconds, written to OPFS under `audio/<meetingId>/<channel>-<n>.webm` through a worker (file sync access handles only work in workers). State whether concatenating the chunks gives one playable file and prove it.
**Explain focus:** what Opus is; why chunked writes survive a crash.
**Checks**
- [you] Record 60 s. A debug button lists the OPFS files and sizes. Another button downloads the concatenated file. Open the downloaded file in Chrome or VLC and report whether it plays, and whether its duration shows correctly and seeking works. If seeking or duration is broken, Claude Code records it in RESULTS.md Decisions: it affects step 2.9.

## 1.8 Live page
**Do**
- Wire it: segments to `asr.worker.ts` with the best model per RESULTS.md. While a segment is still open, send a rolling window about every 2 s for interim text (grey, italic); on segment end, transcribe the final text and replace the interim in place (black). Append committed segments to `transcript/<meetingId>.jsonl` in OPFS (temporary; SQLite replaces it in Phase 2).
- `src/app/LivePage.tsx`. Channels stay separate ("You" for mic, "Remote" for tab).
- A dev-only "Compare to reference" box: choose a fixture, compute WER of committed text against its `.ref.txt`.
**Explain focus:** why interim and committed are separate; what the overlap is for.
**Checks**
- [you] Play fixture 01 through a YouTube-style tab (or a local player tab) with tab audio shared, mic muted. Press compare. Report WER.
- [auto] Compare it to the batch WER in RESULTS.md. Pass if live WER is within 0.10 of batch (my call); otherwise explain why (segment cuts, overlap, interim replacing) and recommend one fix.
- [you] Speak into the mic for a minute: "You" text appears, the UI never freezes.

## 1.9 GATE: kill the tab mid-call
**Do**
- On app start, scan OPFS for meetings without an end marker and offer "Recover meeting". Show recovered audio duration and last committed text time.
**Gate:** after killing the tab during a 3-minute recording, reopening shows the audio and the text intact up to the last 10 seconds.
**Checks**
- [you] Start a recording (tab plus mic), wait about 3 minutes, close the tab with the X, reopen. Report the recovered audio duration, the last committed text time, and how many seconds were lost. Run it twice.
- [auto] Claude Code writes both runs to RESULTS.md and states PASS or FAIL. FAIL means STOP and fix.

---

# Phase 2: Archive

Goal: one database worker owns everything stored; search finds things by words and by meaning; clicking a result plays the moment. Read DESIGN.md "Storage and search" and "Frontend".

## 2.1 Lab 07: SQLite in OPFS
**Do**
- `lab/07-sqlite/`: `@sqlite.org/sqlite-wasm` in a worker with the `opfs-sahpool` VFS (read the official persistence docs). Insert 10,000 rows, reload the page, count them. Page prints PASS if the count matches.
**Checks**
- [you] Run, reload, report the PASS line. Open the page in a private window and report exactly what changes. Open a second normal tab and report what happens.

## 2.2 Lab 08: full-text search
**Do**
- `lab/08-fts/`: confirm FTS5 is compiled in (`sqlite_compileoption_used`). Load about 3,000 synthetic segments built from your `.ref.txt` files (sentence shuffles, no invented meaning needed). Try `MATCH`, `bm25()` ordering and prefix queries; print top 5 and milliseconds.
**Explain focus:** what an inverted index is, what BM25 rewards.
**Checks**
- [you] Report FTS5 available (yes or no), query times, and one query where ranking surprised you.

## 2.3 Lab 09: embeddings
**Do**
- `lab/09-embeddings/`: Transformers.js feature-extraction with a small 384-dimension sentence model (all-MiniLM-L6-v2 family; verify the exact repo id). Embed 20 sentences, cosine similarity in plain JS. Find a query where keywords and meaning disagree ("pricing" vs "cost").
- `src/lib/cosine.ts` with a check script.
**Checks**
- [auto] Cosine check: identical vectors give 1, orthogonal give 0, opposite give -1.
- [you] Page shows PASS if vector length is 384 and the "cost" sentence ranks above an unrelated one for the query "pricing". Report the numbers.

## 2.4 Database worker
**Do**
- `src/workers/db.worker.ts` and `src/workers/migrations/001_init.sql` implementing the tables in DESIGN.md. API: `createMeeting`, `insertSegments`, `search(query, k)` (keyword only for now), `getMeeting(id)`, plus a change feed any screen can subscribe to.
- Web Locks so only one tab owns the database; a second tab shows "already open in another tab".
- If OPFS or the VFS is unavailable: blocking banner. Never an in-memory fallback.
**Checks**
- [you] Insert rows via a dev page, reload, see them. Second tab shows the lock message. Private window shows the blocking banner (or, if sahpool works there, tell Claude Code what you saw and it records it).
- [auto] `npx tsc --noEmit`.

## 2.5 Move transcripts into SQLite
**Do**
- Live page commits segments through the database worker. Stop writing JSONL. Recovery (1.9) now reads from the database. Delete the JSONL code.
**Checks**
- [you] Repeat the 1.9 kill-tab test once. Report seconds lost.

## 2.6 Chunking and embedding worker
**Do**
- `src/lib/chunk.ts`: group segments into chunks: cut at a segment boundary once a chunk spans at least 30 s of speech, never above 60 s, never split a segment (my call). Pure function.
- `src/workers/embed.worker.ts`: loads the embedding model, embeds each chunk as it is committed; store as a 384 x 4 = 1,536-byte BLOB.
**Checks**
- [auto] Chunk checks with synthetic segments: every chunk but the last is 30 to 60 s; no segment appears in two chunks; order and coverage are complete.
- [you] After recording 3 minutes, the page shows chunk count equal to embedding count.

## 2.7 Hybrid search
**Do**
- `src/lib/search.ts`: FTS5 top 20, brute-force cosine top 20 over a Float32Array, merged with reciprocal rank fusion (score = sum of 1/(60 + rank), ranks starting at 1; 60 is the usual constant), top 10 returned. Pure RRF function.
**Explain focus:** why fuse ranks, not scores.
**Checks**
- [auto] RRF check: list A = [a,b,c], list B = [b,c,d] gives order b, c, a, d with scores b = 1/62 + 1/61, c = 1/63 + 1/62, a = 1/61, d = 1/63. Cosine top-k check on a tiny matrix.
- [you] Search "pricing" on a meeting where only "cost" was said, and an exact person name that appears once. Report whether each is found.

## 2.8 Import page
**Do**
- `src/app/ImportPage.tsx`: drop an audio file, decode to 16 kHz mono, run through the same pipeline as live, store as a meeting. Warn above 60 minutes (show the memory estimate); suggest the PCM route from 0.3 for longer files.
**Checks**
- [you] Import fixture 01. It appears in the archive, is searchable, and has audio.

## 2.9 Archive and meeting pages
**Do**
- `ArchivePage.tsx` (list, Ctrl+K global search with instant results, keyboard first) and `MeetingPage.tsx` (transcript, click a word to play from that second, highlight the current word). Virtualized transcript list.
- Seeking trap: check RESULTS.md Decisions from 1.7. If MediaRecorder WebM seeking or duration is broken, say so and propose one fix before building the click-to-play.
**Checks**
- [you] On a 10-minute or longer meeting, click a word at about the 8-minute mark. Report how many seconds off the audio starts. Pass if within 1 s.
- [you] Ctrl+K "pricing": results appear while typing, Enter opens the meeting at the right time.

## 2.10 Folder mirror and storage settings
**Do**
- Button using the File System Access API (`showDirectoryPicker`) that writes the `.sqlite` export and the audio files. Settings page: `navigator.storage.persist()`, quota and usage.
**Checks**
- [you] Pick a folder; confirm the files appear in File Explorer; open an audio file in VLC or Chrome. Report storage quota and whether persistence was granted.

## 2.11 GATE: 20 meetings, fast search, click to play
**Do**
- Dev "Seed demo data" that creates 20 meetings from fixtures (reuse the real audio, split or repeated; label them clearly as demo). Show search time (`performance.now`) next to results.
**Gate:** search returns in under 1 s for 10 different queries on 20 meetings, and clicking a result plays the matching moment.
**Checks**
- [you] Run 10 queries. Report max and median time. Click 5 results and report whether each started within 1 s of the right moment.
- [auto] Claude Code records and states PASS or FAIL.

---

# Phase 3: Summaries

Goal: speaker labels, then summaries and answers that cite real transcript text. Read DESIGN.md "Streaming pipeline" (diarization) and "Local LLM".

## 3.1 Lab 10: speaker turns
**Do**
- `lab/10-diarize/`: pyannote segmentation 3.0 ONNX in Transformers.js (read the Whisper Diarization demo source and the library docs for the exact model id and class). Run on `04-two-person`; print turns with start and end.
**Checks**
- [you] Listen to the first minute. Report how many speaker changes you hear versus how many turns the page printed.

## 3.2 Lab 11: voiceprints
**Do**
- Create `fixtures/04-two-person.labels.json`: you write about 10 turns by listening, `[{startMs, endMs, speaker: "A" | "B"}]`. Claude Code supplies the file shape and a page that plays each turn so labeling is quick.
- `lab/11-voiceprints/`: embed each labeled turn with the speaker-embedding model used by the Whisper Diarization demo (verify), print the cosine matrix, show mean similarity within the same speaker and between speakers.
**Explain focus:** what a voiceprint is; why two clusters should appear.
**Checks**
- [you] Report the within and between averages. Claude Code states whether the gap is clear and picks a starting threshold, recorded in RESULTS.md.

## 3.3 Diarization worker and clustering
**Do**
- `src/workers/diarize.worker.ts`: `diarize(samples, startMs) => turns`.
- `src/lib/cluster.ts`: simplest method first: online assignment to the nearest speaker centroid when cosine is at least the threshold, else a new speaker. Pure function.
**Checks**
- [auto] Cluster checks: two well-separated synthetic groups give two speakers; one group gives one; centroid updates are stable.
- [auto] Run on the labeled fixture and compute accuracy after the best A/B mapping. Pass at 85% or above (my call). Tune the threshold on 3.2's data and report before and after.

## 3.4 Re-cluster scheduler and speaker UI
**Do**
- Every 30 s re-cluster the last few minutes; one full pass at meeting end; store one embedding per speaker.
- UI: speaker chips recolor with a short animation when labels change. Renaming applies to every segment of that speaker in one transaction, optimistic, with rollback and a toast if the write fails. Dev toggle "fail next write".
**Checks**
- [you] Run a two-person recording. Report whether labels changed after the 30 s pass and whether the animation read as a correction.
- [you] Rename a speaker: instant. Turn on "fail next write", rename again: rolls back with a toast.

## 3.5 Lab 12 and LLM worker
**Do**
- `src/workers/llm.worker.ts` with `@mlc-ai/web-llm`: `load(modelId)` and `generate(prompt, schema)` using the library's structured JSON output if its README documents one (verify). The LLM only runs after the meeting, never during capture (GPU contention).
- Test material: `fixtures/meetings/*.json` with five transcripts with timestamps: two real (01 and 04 from the `.ref.txt` files, if they have content for it) and three written by Claude Code (standup, client call, lecture) with 3 to 5 planted action items each, listed in a separate `*.truth.json`. Owner skims the planted ones to confirm they are sensible.
- `lab/12-webllm/`: one 1B-class model (sizes in DESIGN.md Local LLM), three prompts and three temperatures, on one transcript. Count invented action items against the truth file. Repeat with one smaller and one larger model.
**Explain focus:** tokens, context window, temperature, 4-bit quantization.
**Checks**
- [you] Report model load time, tokens per second if shown, and the invented and missed counts per run. Claude Code records them and recommends one default model.

## 3.6 Summaries with grounded action items
**Do**
- `src/lib/summarize.ts`: split into 5 to 10 minute blocks, extract JSON per block (decisions, action items with `startMs` and a short `quote`, open questions), then merge and de-duplicate. Drop any item whose `startMs` is not inside the transcript or whose `quote` is not (approximately) in the text at that time.
**Checks**
- [auto] Check script with a stub LLM: an item with a bad timestamp is dropped; an item with a fabricated quote is dropped; duplicates merge; block sizes are 5 to 10 minutes.
- [you] Run on one real meeting. Read the summary and say what is wrong or missing.

## 3.7 Ask across meetings
**Do**
- Ask page: retrieve with `search.ts`, give the model only those chunks with ids, require an answer with chunk-id citations, remove any claim citing an id that was not retrieved, show the cited snippets with play buttons.
**Checks**
- [auto] Stub LLM check: a citation to a non-retrieved id is stripped; an answer with no valid citation is replaced by "I could not find this in your meetings".
- [you] Ask 5 questions you know the answer to. Report for each: right or wrong, and whether the cited snippet really supports it.

## 3.8 GATE: every action item is supported
**Do**
- A dev page runs summarization on the five test meetings and prints per item: quote, timestamp, supported yes or no (substring or at least 80% word overlap against the segment text at that time), and for the three synthetic meetings recall against the truth files.
**Gate (my call):** zero unsupported action items in the output, and recall of planted action items at least 70%.
**Checks**
- [you] Run it and paste the output.
- [auto] Claude Code computes and states PASS or FAIL, writes RESULTS.md. FAIL means STOP and recommend one fix (smaller blocks, stricter prompt, bigger model).

---

# Phase 4: Proof

Goal: prove privacy and ship. Read DESIGN.md "Frontend" (proof of privacy) and "Compatibility and fallbacks".

## 4.1 Self-host model weights
**Do**
- `scripts/fetch-models.mjs` downloads exactly the files the app uses (ASR, embeddings, diarization, speaker embedding, LLM) into `public/models/` with `manifest.json` (name, bytes, sha256). Configure Transformers.js for local paths with remote models disabled; configure WebLLM and parakeet.js to read from `/models/`.
- Report total size. Flag the hosting constraint: many static hosts cap single file sizes and bandwidth; the weights total 1 to 2 GB per new user (DESIGN.md). Ask the owner to pick a host before 4.7. Do not guess.
**Checks**
- [auto] Grep `src/` for third-party model hosts (`huggingface.co`, `cdn.jsdelivr.net`, `unpkg.com`); none remain.
- [auto] Manifest checksums verify.
- [you] Disable network access in DevTools after the page loads, then transcribe one fixture. It works.

## 4.2 Strict CSP
**Do**
- `lab/13-csp/`: start strict, read the console, loosen one thing at a time.
- Then the real policy in `public/_headers` (and `preview.headers`), starting from `default-src 'self'; connect-src 'self'; worker-src 'self' blob:; script-src 'self' 'wasm-unsafe-eval'` plus COOP and COEP. Loosen only what a console violation proves is needed; list each loosening and why in RESULTS.md.
**Checks**
- [auto] Build, serve with `vite preview`, fetch headers, print the CSP.
- [you] Record 1 minute, search, summarize. Report the number of CSP violations in the console. Pass at zero.

## 4.3 Service worker and offline
**Do**
- `src/sw.ts` precaches the app shell and model files, counts every request, never fetches third-party hosts.
**Checks**
- [you] Load once online, then Offline in DevTools, hard reload. App loads. Report.

## 4.4 Proof panel
**Do**
- `src/app/ProofPanel.tsx`: "requests to other origins since load" (service worker log plus `PerformanceObserver`), same-origin requests shown separately, and an Airplane mode button that tells the user to disconnect and then records a meeting.
**Checks**
- [you] After a recording, the other-origin counter is 0. Report. Then deliberately add a fetch to an external URL in a throwaway change (Claude Code does it, then reverts it) and confirm the counter goes to 1 and CSP blocks it.

## 4.5 Tiers and benchmark
**Do**
- `src/lib/tiers.ts`: detect WebGPU, tab-audio capture, OPFS, SharedArrayBuffer; return tier 1, 2 or 3 per DESIGN.md; run the 10-second benchmark clip and choose the model. Staged download: ASR first, summary model offered after the first meeting.
**Checks**
- [auto] Table check with fake capability objects covering each tier and mixed failures.
- [you] Open in Chrome (expect tier 1) and Firefox (report tier and behaviour). Report the benchmark's choice and time on your machine.

## 4.6 Landing page and write-ups
**Do**
- Landing page copy and layout (simple, fast), a 60-second demo script (shot list, not the video), and three blog drafts in `docs/blog-1.md` to `blog-3.md`, built only from RESULTS.md and what the project actually measured. Suggested topics: what moved WER, how the privacy proof works, why a Web Worker architecture.
**Checks**
- [auto] A script extracts every number from the blog drafts and checks each appears in RESULTS.md. Anything missing is removed or sourced.
- [you] Record the demo video yourself.

## 4.7 GATE: clean profile, network off
**Gate:** on a fresh Chrome profile, after the first load, with the network off: the app loads, records (mic, and tab if tier 1), searches, and summarizes.
**Checks**
- [you] Do the full run. Report each of the four actions as OK or the exact error.
- [auto] Claude Code writes the result, updates the progress list, and lists open risks from DESIGN.md "Risks" that are still unproven.
