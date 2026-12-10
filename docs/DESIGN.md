> Design reference for meeting-memory, exported from the design doc. Two widgets (architecture diagram, roadmap) were dropped in export.
> **docs/PLAYBOOK.md overrides the "Build plan" section below where they differ.** The Build plan was written assuming the owner writes the code; in practice Claude Code writes all code and explains it.

# Local-first live meeting memory: design

Dec 10, 2026 · @Sanjay

## Product

A browser app that listens to your meetings, transcribes them live with speaker labels, and keeps every meeting in a private, searchable archive on your own machine. After the call it writes the summary and action items. Weeks later you ask "what did the client say about pricing?" and get an answer with a timestamp that plays the original audio.

Nothing leaves the device. After the one-time model download, the app makes no network requests, and it proves that on screen.

**Who it is for first:** you. Client calls, lectures and standups are the daily-use test. If you would not open it every working day, cut scope or stop.

**Why it beats the cloud tools:**

- No bot joins the call. You stay responsible for telling people you are recording.
- Marginal cost is zero. Inference runs on the user's GPU, so there is no per-minute bill.
- Works offline, on a plane or behind a client's firewall.
- Privacy is checkable rather than promised: a strict `connect-src 'self'` policy plus a live "requests since load: 0" counter in the UI.

**Success at day 30:** you search across a month of your own meetings, get the right passage in under a second, and click to hear it.

**Non-goals for v1:** mobile, cloud sync, team sharing, a Zoom or Meet integration, studio-grade diarization.

**Anti-goal:** a transcript dump. A transcription page that exports a .txt already exists many times over; the archive, search and cross-meeting questions are the product.

## Prior art and the gap

Local meeting notes already exist as desktop apps, so the idea is not novel. The open lane is a browser version that needs no install and whose privacy can be checked.

| Tool | Form | What it does | Gap vs this idea |
| --- | --- | --- | --- |
| [Meetily](https://dev.to/andrew-ooo/meetily-review-2026-privacy-first-ai-meeting-assistant-29h3) | Desktop (macOS, Windows), MIT | Live Parakeet or Whisper transcription, [diarization, Ollama summaries](https://alternativeto.net/software/meetily/about/) | Needs an install; no zero-setup demo |
| [Hyprnote / Anarlog](https://hn.svelte.dev/item/44725306) | Desktop, open source | Bot-free system audio capture, local notes and summaries | Same: install, desktop only |
| [Granola](https://dev.to/sujiths/best-meeting-notes-software-in-2026-ai-meeting-assistants-compared-4cgf) | Mac app | Bot-free, polished notes | One review says [notes are stored on AWS](https://dev.to/creeta/meetily-runs-whisper-and-ollama-locally-no-cloud-no-bot-2cl3), so not local-only |
| [Whisper Web](https://github.com/xenova/whisper-web), [Whisper Diarization](https://xenova-whisper-speaker-diarization.static.hf.space) | Browser demos | One-shot file transcription, speaker segmentation, fully in-tab | No live capture, no archive, no search |

**What desktop apps do better:** they capture system audio natively, so they work with any call app on any browser. A browser can only capture tab audio, and only in Chrome and Edge (see Audio capture).

**What a browser version does better:**

- Zero install: a visitor tries it from a link in 30 seconds.
- Checkable privacy: the page's own network log shows no requests.
- One codebase for Windows, macOS, Linux and ChromeOS.

**Blunt read:** as a product competing for meeting-notes users, desktop wins on capture. As a flagship that shows frontend, streaming and local-AI engineering, the browser constraint is the harder and more impressive build. Pick the goal before you start; this doc assumes the second.

## Architecture

Separate workers do the heavy work; the UI thread only draws what the database worker tells it.

&#91;embedded content: architecture · audio capture, 3 workers, UI thread\]

Audio enters through an AudioWorklet and a recorder. The inference worker turns speech into text, speaker labels and vectors. Interim text goes straight to the screen, while committed rows go to the database worker, which is the single source of truth and pushes changes to the UI. The LLM worker reads and writes the same database after the meeting.

## Audio capture

Capture two separate channels: your microphone and the meeting tab's audio. Keeping them apart gives you the "You" speaker label for free and halves the diarization problem, because only the tab channel needs speaker separation.

**Mic:** `getUserMedia` with echo cancellation on. Recommend headphones; with speakers, the mic re-records remote voices.

**Tab audio:** `getDisplayMedia({ audio: true })`. The user picks a tab and ticks "Share tab audio". Chrome offers th[e tab-audio option in its Chrome Tab pane](https://developer.chrome.com/docs/web-platform/screen-sharing-controls.md.txt). It works for any call app running in a browser tab, such as Meet, Teams web or Zoom web.

**Browser limits (this is the biggest product constraint):**

- [Firefox implements the API but ignores the audio part](https://dev.to/flo152121063061/i-tried-to-capture-system-audio-in-the-browser-heres-what-i-learned-1f99), with no error, and Safari behaves the same. Mobile browsers do not support it.
- [caniuse](https://caniuse.com/mdn-api_mediadevices_getdisplaymedia_audio_capture_support) shows Firefox unsupported and Edge supported from version 79.
- Desktop-app calls (the Zoom or Teams native client) are not capturable as a tab. System-audio capture varies by OS; test Windows, macOS and Linux separately before promising it.
- Fallback for everyone else: mic-only mode, plus importing an audio or video file.

**Capture path, all off the main thread:**

1. Each stream feeds an `AudioWorklet` that resamples to 16 kHz mono Float32. The VAD model expects 16 kHz; the [VAD library's first step is resampling to 16000 Hz](https://docsearch.algolia.com/mcp/docs/repo/ricky0123/vad).
2. The worklet writes into a ring buffer in a `SharedArrayBuffer`. Workers read from it; the UI thread never touches raw samples.
3. In parallel, `MediaRecorder` encodes each stream to Opus and writes a chunk to OPFS every few seconds. A crash loses seconds, not the meeting, and the saved audio powers click-to-play later. Opus at speech bitrates is on the order of 10 to 15 MB per hour (approximate; measure it).
4. A Screen Wake Lock keeps the machine awake during a meeting.

**Permission UX:** the browser forces a picker every session. Show a short pre-flight screen: mic level meter, tab chosen, tab-audio level meter, "models loaded" tick. Start only when all three are green, because a silent tab-audio stream is the most common failure.

## Streaming pipeline

The pipeline is VAD, then segmenter, then ASR, then diarization, then commit. Text shows in two states: interim (fast, grey, may change) and committed (stable). Diarization lags the text on purpose.

**1. VAD.** Silero VAD through ONNX Runtime Web, e.g. the [@ricky0123/vad](https://github.com/ricky0123/vad) library, which [runs Silero VAD in the browser](https://github.com/Sahl-AI/vad). It cuts the stream into speech segments and drops silence, so the ASR model never runs on dead air.

**2. Segmenter.** Close a segment at a natural pause, with a hard cap of roughly 20 to 30 seconds. Keep a small overlap between segments so words on a boundary are not lost.

**3. ASR.** Recommended model: NVIDIA Parakeet TDT 0.6B v3 through [parakeet.js](https://ysdede.github.io/parakeet.js/api/), which runs client-side with WebGPU or WASM and offers [long-form chunking and real-time streaming flows](https://ysdede.github.io/parakeet.js/api/). A working demo uses a [500 ms progressive update loop](https://huggingface.co/spaces/RobinsAIWorld/parakeet-v3-streaming/blob/main/README.md) in a Web Worker. The library's [webgpu-hybrid mode](https://huggingface.co/spaces/andito/parakeet-v3-streaming/blob/main/source/src/worker.js) puts the encoder on WebGPU and an INT8 decoder on WASM.

**Language catch:** Parakeet v3 covers [25 European languages](https://huggingface.co/striimit/parakeet-tdt-0.6b-v3-webgpu). Tamil and Hindi are not among them. Route those meetings to Whisper through [Transformers.js](https://huggingface.co/spaces/Xenova/whisper-speaker-diarization/commit/3ba2cf63839483ebc96f123b39a535a5b2f0336a), which is slower but multilingual. Build a model registry with a per-language route from day one.

**4. Diarization (remote channel only).** pyannote segmentation 3.0 as ONNX [runs in Transformers.js v3](https://huggingface.co/onnx-community/pyannote-segmentation-3.0/discussions/1), and there is a [fully in-browser Whisper plus speaker-segmentation demo](https://xenova-whisper-speaker-diarization.static.hf.space) to learn from. For embeddings, a [speaker-embedding model converted to ONNX](https://huggingface.co/daniel-g-c/scriba-models) (about 26 MB) is available.

Pyannote-style pipelines are offline algorithms. Do not pretend they stream. Use late diarization:

1. Live view labels turns "You" (mic channel) or "Remote" (tab channel) immediately.
2. Every 30 seconds, a background pass re-clusters the last few minutes of remote audio and splits "Remote" into "Remote 1, 2, 3". Labels may flip; the UI animates the change.
3. When the meeting ends, a final full-meeting clustering pass fixes labels for good and stores one embedding per speaker.

**5. Commit.** Each committed segment writes one row with word-level timestamps, the channel, the speaker, a confidence value and the model versions used. Interim text lives only in memory.

**Unmeasured, so measure first:** the real-time factor on a mid-range laptop GPU, and on WASM-only machines. Phase 0 produces these numbers before any UI work. Target: transcription finishing well ahead of speech, with GPU headroom left for VAD and diarization.

## Local LLM: summaries, action items, questions

Use a small local model for structured extraction, never for open-ended reasoning. Small models are good at [classification, short summarization and entity extraction](https://dev.to/jtorchia/i-stuffed-a-tiny-llm-inside-a-nextjs-app-heres-what-i-learned-a2g) and weak at anything harder, so design every LLM job as a narrow, checkable task.

**Runtime:** [WebLLM](https://dev.to/creeta/qwen3-in-the-browser-zero-keys-webllm-0283-hands-on-3ai2) runs Qwen3, Llama 3, Phi 3, Gemma and Mistral over WebGPU, with streaming and structured JSON output. Weights land in the browser cache, so the download is a first-visit cost.

**Model sizes** (from one [2026 WebLLM guide](https://pinggy.io/amp/blog/run_llm_in_browser_webgpu/); verify against the current model list before committing. Memory is WebLLM's estimate for weights plus a 4096-token context, and the Qwen3 0.6B row is rounded):

| Model | Download | GPU memory needed |
| --- | --- | --- |
| Qwen3 0.6B | 335 MB | about 1.4 GB |
| Llama 3.2 1B | 695 MB | about 880 MB |
| Qwen3.5 2B | 1.06 GB | about 2.2 GB |
| Llama 3.1 8B | 4.5 GB | about 5 GB |

Practical ceiling in the browser is [3B to 7B parameters](https://www.sitepoint.com/local-first-ai-webgpu-chrome-guide/), set by the 4 to 8 GB of GPU memory most machines expose. Default to the 1B to 2B class and let users opt into bigger.

**Picking a model per device:** there is [no programmatic way to know whether a device can run a given model](https://web.dev/articles/llm-sizes?authuser=44). So load the default, time a 10-second warm-up, and fall back to a smaller model if it fails or is too slow. Offer a manual override.

**Zero-download tier:** Chrome's built-in Gemini Nano needs nothing from your bundle but is [desktop Chrome only, with 22 GB free disk and more than 4 GB of VRAM](https://pinggy.io/amp/blog/run_llm_in_browser_webgpu/). Treat it as an optional fast path behind feature detection.

**Jobs, in order of value:**

1. **Meeting summary.** Split the transcript into 5 to 10 minute blocks, extract per block with a fixed JSON schema (topics, decisions, action items with owner and due date if stated, open questions), then merge blocks in a second pass. Map-reduce keeps each prompt inside a small model's context.
2. **Action items.** Every item stores the transcript timestamp it came from. If the model cannot point to a timestamp, drop the item.
3. **Ask across meetings.** Retrieve first (full-text plus embeddings, see Storage), then give the model only the top passages and require an answer that cites them. The UI always shows the source snippet beside the answer, so a wrong answer is visible instead of trusted.

**GPU contention:** ASR, VAD and diarization own the GPU during a meeting. Run summaries after the meeting ends, or in idle gaps. Never load the LLM while recording on a low-memory machine.

## Storage and search

One database, one owner. A single worker holds an SQLite database in OPFS; everything else asks that worker.

**Engine:** the official [@sqlite.org/sqlite-wasm](https://blog.openreplay.com/sqlite-browser-opfs/) build, maintained by the SQLite project, with OPFS persistence. OPFS only works [inside a Worker](https://sqlite.org/wasm/doc/tip/persistence.md), not on the UI thread.

**VFS choice:** use `opfs-sahpool`. The default `opfs` VFS [needs COOP/COEP headers for SharedArrayBuffer](https://sqlite.org/wasm/doc/trunk/persistence.md), while `opfs-sahpool` needs none and suits a single-tab app. The tradeoff is no concurrent access, so the app takes a lock and tells the user if a second tab opens. Serve with COOP/COEP anyway, because threaded WASM inference wants it (the [Parakeet demo](https://huggingface.co/spaces/ysdede/parakeet.js-demo/blob/main/README.md) sets them).

**Never fail silently:** if OPFS is unavailable (for example in private browsing, where [persistence is limited](https://sqlite.org/wasm/doc/tip/persistence.md)), show a blocking banner. An in-memory fallback that quietly discards a meeting is the worst failure this app can have. Also request persistent storage and show the quota in settings.

**Tables:**

| Table | Holds | Notes |
| --- | --- | --- |
| meetings | id, title, start time, duration, sources, audio path, model versions | One row per recording |
| segments | meeting, channel, speaker, start ms, end ms, text, confidence, words as JSON | The unit of search and playback |
| speakers | meeting, label, display name, voice embedding | Names can be matched across meetings by embedding |
| chunks | meeting, start ms, end ms, text, embedding | About 30 to 60 seconds of speech each, for retrieval |
| summaries | meeting, kind, JSON, model | Summary, decisions, action items with source timestamps |
| segments\_fts | FTS5 index over segment text | Keyword search with ranking |

**Search:** hybrid. Keyword search through FTS5 and semantic search through embeddings, merged with reciprocal rank fusion. Embeddings come from a small 384-dimension model through Transformers.js.

**Skip a vector database.** Arithmetic: 6,000 chunks (about 100 hour-long meetings) at 384 floats of 4 bytes is roughly 9 MB. Brute-force cosine similarity over a Float32Array in a worker is instant at that size. Add an index only if you pass about 100,000 chunks (around 150 MB).

**Durability:** browser storage can be cleared by the user or evicted. Offer a one-click mirror to a folder the user picks (File System Access API, Chromium), writing the .sqlite file and the Opus audio. That also removes any lock-in worry and is a good demo line: your meetings are plain files you own.

## Frontend

**Stack:** React, TypeScript, Vite, static hosting. No server framework: there is no server, and Next.js would add nothing. Use Comlink (or a thin typed message layer) for worker calls.

**Principle:** the UI thread only renders. Workers own audio, models and the database. The UI subscribes to a change feed from the database worker, the same shape as a sync engine, so every screen updates from one source of truth.

**Screens:**

1. **Pre-flight.** Mic meter, tab picker, tab-audio meter, model status, a "requests since load: 0" counter. Start unlocks when all are green.
2. **Live view.** A virtualized transcript. Interim text is grey and italic and is replaced in place when committed. Speaker chips start as "You" and "Remote" and recolor when late diarization lands, with a short animation so the change reads as a correction, not a glitch.
3. **Archive.** Meeting list with search. Command-K opens global search with instant results as you type, keyboard first.
4. **Meeting page.** Waveform with one lane per speaker, transcript, summary, action items. Click any word to seek the audio and highlight the current word as it plays.
5. **Ask.** A question box across all meetings. Each answer shows its cited snippets with play buttons.

**Patterns this showcases:**

- **Optimistic UI:** renaming a speaker or ticking an action item updates instantly, writes in the background, and rolls back with a toast if the write fails. Renaming "Remote 2" to a name applies to every segment of that speaker at once.
- **Offline and workers:** a service worker precaches the app shell and the model files, so after first load the whole app runs with the network off.
- **Performance:** virtualized lists, `content-visibility`, and no main-thread audio work.

**Proof of privacy (build this early, it is the demo):**

- A strict `Content-Security-Policy` with `connect-src 'self'`.
- Host the model weights on your own origin, so the policy stays strict even during download. Check hosting bandwidth costs before launch, since each new user pulls roughly 1 to 2 GB.
- A live counter fed by a service-worker fetch log and `PerformanceObserver`, plus an "airplane mode" button that tells the user to disconnect and then records a meeting.

**Staged first run:** download the ASR model first (the app is usable for transcription), then offer the summary model after the first meeting. A single 1.5 GB wait before anything works will lose most visitors.

## Compatibility and fallbacks

Ship three tiers, chosen by feature detection at load, not by browser name.

| Tier | Needs | Experience |
| --- | --- | --- |
| 1. Full | Chrome or Edge desktop, WebGPU, tab-audio capture | Live meeting capture with both channels, speaker labels, summaries |
| 2. Mic only | Any modern browser with a microphone | Capture your side or an in-room conversation; no remote-speaker capture |
| 3. Import | Any browser | Drop in an audio or video file, process it into the archive |

**Known gaps to design around:**

- **WebGPU is uneven.** [Safari needs 18.4 or later](https://dev.to/captionly/free-video-subtitles-in-seconds-no-signup-no-watermark-no-upload-2n36) for the f16 operations Whisper uses, Linux Chrome has WebGPU behind a flag in some distributions, and some Android devices report WebGPU but crash on the first kernel. Without WebGPU, [Transformers.js falls back to WASM](https://blog.logrocket.com/?p=214704), slower but working, and parakeet.js has a [WASM mode for compatibility-first setups](https://ysdede.github.io/parakeet.js/api/).
- **Do not hardcode the device.** One builder's conclusion after testing was to [let the library auto-detect](https://dev.to/fzsheik/how-i-built-a-private-audio-transcription-tool-in-browser-using-transformersjs-1fl0) rather than force `webgpu`.
- **Tab audio is Chromium desktop only** (see Audio capture), so Safari and Firefox users land in tier 2 or 3.
- **Hour-long recordings in a tab are a known weak spot.** One tutorial calls in-browser Whisper [practical for clips of a few minutes](https://blog.openreplay.com/add-video-captions-ai-browser/) and points long recordings to hosted services. This app has to prove otherwise through chunked, VAD-gated streaming. That is the central engineering claim, so test it with a 90-minute recording early.

**First-run benchmark:** after the model loads, transcribe a 10-second built-in clip and time it. If the real-time factor is poor, switch to a smaller or WASM-friendly model and say so in the UI. Store the result so the check runs once per device.

## Build plan

About nine weeks of full-time work in five phases. Each phase teaches one new area by pairing it with something you build, and ends with a pass-or-fail gate. The durations are my estimate; double the calendar time if you work part-time.

&#91;embedded content: build plan · 5 phases, 5 gates\]

### How every phase runs

1. **Read** (up to 1 hour). Skim the linked docs, only enough to try something.
2. **Experiment** in `lab/`. One throwaway page per concept. Break it on purpose: change a setting, feed it bad input, watch what changes.
3. **Build** in `src/`. This is the code that ships.
4. **Explain back.** Write short answers to the phase's questions in `notes/phase-N.md` without looking anything up. If you cannot answer one, go back to step 2. These notes become portfolio blog posts.
5. **Gate.** Run the pass-or-fail check. Do not start the next phase until it passes.

**Quality harness, from week 1.** Judging model output is the hardest part for someone new to AI, so build a small harness first. Put 5 recordings in `fixtures/` (clear English, Indian-accent English, Tamil or Hindi, a two-person call, a noisy room) with a hand-corrected transcript of 2 minutes of each. Write `src/lib/wer.ts`, a [word error rate](https://en.wikipedia.org/wiki/Word_error_rate) function. Every model or setting change gets a before and after number. That is how you learn what each setting does.

### Repo layout

```text
meeting-memory/
  lab/        throwaway experiments, one folder per concept
  fixtures/   test recordings and reference transcripts
  notes/      your explain-back notes, one file per phase
  public/     model files (self-hosted from phase 4)
  src/
    app/      React screens
    audio/    capture.ts, resample.worklet.ts, vad.ts, recorder.ts
    workers/  asr.worker.ts, embed.worker.ts, db.worker.ts, diarize.worker.ts, llm.worker.ts
    lib/      rpc.ts, models.ts, wer.ts
```

### Phase 0: Models (weeks 1 to 2)

**Learn**

- What a sample rate is and why audio models want 16 kHz mono Float32 ([MDN: Web Audio API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API)).
- Why model inference belongs in a Web Worker.
- What speech recognition returns: text, word timestamps, confidence. Real-time factor (RTF) is processing time divided by audio length.
- How Transformers.js runs a model: pipeline, device (`webgpu` or `wasm`), quantized weights. Read the [Transformers.js docs](https://huggingface.co/docs/transformers.js), the [parakeet.js API](https://ysdede.github.io/parakeet.js/api/), and the [Whisper Web source](https://github.com/xenova/whisper-web) as a worked example.

**Experiment in `lab/`**

1. `lab/01-pcm`: decode a .wav with `AudioContext.decodeAudioData`, resample to 16 kHz mono, print its length and draw the waveform on a canvas.
2. `lab/02-whisper-tiny`: transcribe a fixture with Whisper tiny on the main thread. The page freezes; that is the reason for step 3 below.
3. `lab/03-compare`: run the same clip on `webgpu` and `wasm`, and with different quantization. Record time and WER for each.

**Build in `src/`**

1. `npm create vite@latest meeting-memory -- --template react-ts`. In `vite.config.ts`, set the COOP and COEP headers under `server.headers`.
2. `src/lib/wer.ts`: `wer(reference: string, hypothesis: string): number`, word-level edit distance divided by reference word count. Check it by hand on three pairs.
3. `src/lib/rpc.ts`: a small typed request and response wrapper over `postMessage`.
4. `src/workers/asr.worker.ts`: `load(modelId, device)` and `transcribe(samples: Float32Array) => { text, words }`.
5. `src/lib/models.ts`: a registry of model id, supported languages, download size and preferred device. Route Tamil and Hindi to Whisper.
6. `src/app/SpikePage.tsx`: drop a file, decode, send to the worker, show text and timing. Then add a mic button that sends 10-second chunks.
7. The spike: stream the 90-minute fixture in 30-second chunks. Log RTF per chunk and watch memory in Chrome's Task Manager.

**Explain back (`notes/phase-0.md`)**

- Why 16 kHz, mono, Float32?
- What RTF is acceptable for live use, and what was yours?
- Why must inference run in a worker?
- What changed between WASM and WebGPU, and between quantization levels, in speed and WER?
- Where did Parakeet fail on your Tamil or Hindi fixture, and how did Whisper compare?

**Gate:** the 90-minute file finishes with RTF comfortably below 1 and the tab stays alive.

### Phase 1: Capture (weeks 3 to 4)

**Learn**

- What a voice activity detector (VAD) outputs: a speech probability per short frame. The start threshold and minimum speech length trade missed words against false triggers. Read the [VAD docs](https://vad.ricky0123.com) and [the library](https://github.com/ricky0123/vad).
- What an AudioWorklet is: code that runs on the audio thread in small blocks, so it keeps working while the UI is busy ([MDN: AudioWorklet](https://developer.mozilla.org/en-US/docs/Web/API/AudioWorklet)).
- How a ring buffer in a `SharedArrayBuffer` passes samples between threads without copying.
- How tab audio capture works and where it fails ([MDN: Screen Capture](https://developer.mozilla.org/en-US/docs/Web/API/Screen_Capture_API/Using_Screen_Capture)).
- What Opus is and how `MediaRecorder` produces it.

**Experiment in `lab/`**

1. `lab/04-vad`: log speech start and end events with timestamps. Change thresholds on the noisy fixture and watch what gets cut.
2. `lab/05-worklet`: write a worklet that measures loudness and posts it to the page. Build a level meter.
3. `lab/06-tab-audio`: capture a YouTube tab, show its level meter, then untick "Share tab audio" and see exactly how it fails.

**Build in `src/`**

1. `src/audio/resample.worklet.ts`: downmix, resample to 16 kHz, write into a ring buffer.
2. `src/audio/capture.ts`: `startCapture({ mic, tab }) => { stop() }`. It checks that the tab stream has an audio track with a non-zero level before returning.
3. `src/audio/vad.ts`: wraps Silero VAD and emits `{ channel, startMs, endMs, samples }`. Cap segments at about 25 seconds with a small overlap.
4. `src/audio/recorder.ts`: `MediaRecorder` per stream, writing a chunk to OPFS every few seconds under `audio/<meetingId>/`.
5. Send segments to `asr.worker.ts`. `src/app/LivePage.tsx` shows interim text in grey and committed text in black.
6. Save committed segments as JSON lines in OPFS for now. SQLite replaces this in phase 2.

**Explain back (`notes/phase-1.md`)**

- What does a VAD output, and what do its threshold and minimum speech length trade off?
- Why does the AudioWorklet run on a separate thread from your UI?
- What happens to the audio if the main thread is busy for two seconds?
- Why keep mic and tab as separate channels?
- What does the browser give you if the user forgets to tick "Share tab audio"?

**Gate:** kill the tab mid-call, reopen the app, and find the audio and text intact up to the last 10 seconds.

### Phase 2: Archive (weeks 5 to 6)

**Learn**

- SQLite compiled to WASM, stored in OPFS, and why it must live in a worker. Read the [SQLite WASM persistence guide](https://sqlite.org/wasm/doc/trunk/persistence.md) and the [OPFS walkthrough](https://blog.openreplay.com/sqlite-browser-opfs/).
- FTS5: a full-text index with BM25 ranking, which scores a match by how rare its words are.
- Embeddings: a model turns text into a list of numbers, and similar meaning lands close together. Cosine similarity measures "close". Start with the feature-extraction pipeline in the [Transformers.js docs](https://huggingface.co/docs/transformers.js).
- Reciprocal rank fusion: merge two ranked lists by position, not by score, because the two score scales are not comparable.

**Experiment in `lab/`**

1. `lab/07-sqlite`: create a database in OPFS inside a worker, insert 10,000 rows, reload the page and confirm they survive. Repeat in a private window and see what changes.
2. `lab/08-fts`: try `MATCH`, `bm25()` and prefix queries on a few thousand segments.
3. `lab/09-embeddings`: embed 20 sentences, compute cosine similarity in plain JavaScript, and find a query where keywords and meaning disagree.

**Build in `src/`**

1. `src/workers/db.worker.ts`: opens the `opfs-sahpool` VFS, runs migrations, exposes `insertSegments`, `search(query, k)` and `getMeeting(id)`.
2. `src/workers/migrations/001_init.sql`: the tables from the Storage section.
3. Move the phase-1 JSON lines into SQLite and stop writing them.
4. `src/workers/embed.worker.ts`: loads a small embedding model and embeds chunks as they are committed.
5. `src/lib/chunk.ts`: group segments into chunks of about 30 to 60 seconds.
6. `src/lib/search.ts`: FTS5 top 20 plus vector top 20, fused with reciprocal rank fusion, top 10 returned.
7. Screens: `ArchivePage.tsx` (list and Command-K search), `MeetingPage.tsx` (transcript, click a word to play from that second), `ImportPage.tsx` (drop an audio file), and a folder-mirror button using the File System Access API.
8. A blocking banner when OPFS is unavailable. Never fall back silently to memory.

**Explain back (`notes/phase-2.md`)**

- Why does keyword search miss "cost" when you search "pricing"?
- Why do vectors alone miss an exact name?
- What does rank fusion do, and why rank instead of score?
- What survives if the user clears site data, and what does the folder mirror save?
- Why is brute-force cosine fine at 6,000 chunks?

**Gate:** with 20 meetings loaded, a search returns in under a second and clicking a result plays the audio at that moment.

### Phase 3: Summaries (weeks 7 to 8)

**Learn**

- Diarization in three steps: find speech turns, turn each into a voiceprint (an embedding), and cluster similar voiceprints into speakers. See the [Whisper Diarization demo](https://xenova-whisper-speaker-diarization.static.hf.space) and the [pyannote segmentation model on Transformers.js](https://huggingface.co/onnx-community/pyannote-segmentation-3.0/discussions/1).
- LLM basics: tokens, the context window, temperature, and quantization (why a 4-bit model fits in a browser). Read [Understand LLM sizes](https://web.dev/articles/llm-sizes?authuser=44) and the [WebLLM repo](https://github.com/mlc-ai/web-llm).
- Prompting for structured JSON, and why a schema beats a free-form answer for small models.
- Map-reduce summarization, and what hallucination and grounding mean in practice.

**Experiment in `lab/`**

1. `lab/10-diarize`: run segmentation on the two-person fixture and print the speaker turns.
2. `lab/11-voiceprints`: embed each turn, print the cosine matrix between turns, and watch two clusters appear.
3. `lab/12-webllm`: load a 1B model in WebLLM and summarize one transcript with three different prompts and temperatures. Count how often it invents an action item. Repeat with a smaller and a larger model.

**Build in `src/`**

1. `src/workers/diarize.worker.ts`: `diarize(samples, startMs) => turns` and `src/lib/cluster.ts` for the clustering step. Start with the simplest threshold method and tune it against your fixtures.
2. A scheduler that re-clusters the last few minutes every 30 seconds and runs one full pass when the meeting ends. Store one embedding per speaker.
3. UI: speaker chips recolor with a short animation when labels change, and renaming a speaker applies instantly, with rollback if the write fails.
4. `src/workers/llm.worker.ts`: `load(modelId)` and `generate(prompt, schema)`.
5. `src/lib/summarize.ts`: split the transcript into 5 to 10 minute blocks, extract JSON per block (decisions, action items with a timestamp, open questions), then merge. Drop any item whose timestamp does not exist in the transcript.
6. Ask across meetings: retrieve with `search.ts`, give the model only those passages, and require an answer that cites them. Show the cited snippets beside the answer.

**Explain back (`notes/phase-3.md`)**

- How does clustering decide that two voiceprints are the same person?
- What breaks when two people talk at once, or one person has a cold?
- What is a context window, and what did you see when a prompt ran past it?
- Why does a JSON schema help a small model?
- Show one wrong summary from your fixtures and say whether the cause was hallucination or lost context.

**Gate:** across 5 meetings, every action item's timestamp points to transcript text that supports it.

### Phase 4: Proof (week 9)

**Learn**

- What a Content Security Policy blocks that a privacy policy cannot ([MDN: CSP](https://developer.mozilla.org/en-US/docs/Web/HTTP/CSP)).
- How a service worker and the Cache API make an app load offline ([MDN: Service Worker API](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API)).
- Feature detection instead of browser sniffing, and how a first-run benchmark picks a model.

**Experiment in `lab/`**

1. `lab/13-csp`: add a strict policy to a small page, read the console violations, and fix them one at a time.
2. `lab/14-offline`: cache a small model with a service worker, switch the network off, and reload.

**Build in `src/`**

1. `public/_headers` (or your host's equivalent): a policy starting from `default-src 'self'; connect-src 'self'; worker-src 'self' blob:; script-src 'self' 'wasm-unsafe-eval'`, plus the COOP and COEP headers. Treat that line as a starting point and loosen only what the console proves is needed.
2. `src/sw.ts`: precache the app shell and the model files, and count every network request it sees.
3. `src/app/ProofPanel.tsx`: "requests since load" from the service worker and a `PerformanceObserver`, plus an airplane-mode button that tells the user to disconnect and then records.
4. `src/lib/tiers.ts`: detect WebGPU, tab-audio capture, OPFS and `SharedArrayBuffer`, pick tier 1, 2 or 3, and run the 10-second benchmark clip.
5. Staged download: ASR model first, summary model offered after the first meeting.
6. A landing page, a 60-second demo video, and three blog posts built from your `notes/` files.

**Explain back (`notes/phase-4.md`)**

- What can a CSP stop that a privacy policy only promises?
- Why must the service worker never fetch from a third-party host?
- What does your benchmark change at runtime, and what did it change on your machine?

**Gate:** on a clean browser profile with the network off, the app loads, records, searches and summarizes.

## Risks, hard problems, and what to cut

The project fails or succeeds on the first two rows. Both are testable in phase 0.

| Risk | Why it matters | Mitigation |
| --- | --- | --- |
| Real-time throughput is unmeasured | If ASR cannot keep ahead of speech on a mid-range laptop, the live view is dead | Phase-0 spike: stream a 90-minute recording, log real-time factor and GPU memory; set the model tier from it |
| GPU contention | VAD, ASR, diarization and the LLM share one GPU | Queue with priorities; LLM only after the meeting; measure peak memory |
| Diarization quality and latency | Offline algorithms; labels will change | Late diarization with a final pass; channel split gives "You" for free; label confidence in the UI |
| Indian-language accuracy | Parakeet v3 lacks Tamil and Hindi | Whisper route; test on your own recordings before claiming support |
| Tab audio is Chromium desktop only | Limits reach to roughly the Chrome and Edge audience | Tier 2 and 3 fallbacks; say so plainly on the landing page |
| First-run download is large | Visitors leave during a long wait | Staged download; progress with sizes; cache and resume |
| Storage loss | Cleared site data or eviction deletes the archive | Persistent-storage request, quota display, folder mirror |
| Desktop competitors | Meetily and Hyprnote already do local notes with native capture | Compete on zero-install and checkable privacy, not on feature count |
| Recording consent | Laws vary and a local tool does not change them | Show a consent reminder at start; no hidden recording |

**Cut first, in this order:** cross-meeting Q&A, speaker naming across meetings, the waveform lanes, the Gemini Nano tier.

**Never cut:** live transcript, durable archive with search, click-to-play audio, the privacy proof panel. Without these it is a transcript page, which is the anti-goal.

## Sources

Checked 2026-12-10. Facts about libraries and browsers come from the pages below; time and effort figures in the build plan and the Opus size are my estimates.

- Competitors: [Meetily review](https://dev.to/andrew-ooo/meetily-review-2026-privacy-first-ai-meeting-assistant-29h3), [Meetily on AlternativeTo](https://alternativeto.net/software/meetily/about/), [Hyprnote launch thread](https://hn.svelte.dev/item/44725306), [meeting notes comparison](https://dev.to/sujiths/best-meeting-notes-software-in-2026-ai-meeting-assistants-compared-4cgf), [Meetily vs Granola storage note](https://dev.to/creeta/meetily-runs-whisper-and-ollama-locally-no-cloud-no-bot-2cl3)
- Browser demos: [Whisper Web](https://github.com/xenova/whisper-web), [Whisper Diarization](https://xenova-whisper-speaker-diarization.static.hf.space)
- Audio capture: [Chrome screen-sharing controls](https://developer.chrome.com/docs/web-platform/screen-sharing-controls.md.txt), [caniuse: getDisplayMedia audio](https://caniuse.com/mdn-api_mediadevices_getdisplaymedia_audio_capture_support), [system audio write-up](https://dev.to/flo152121063061/i-tried-to-capture-system-audio-in-the-browser-heres-what-i-learned-1f99)
- VAD: [ricky0123/vad](https://github.com/ricky0123/vad), [VAD docs index](https://docsearch.algolia.com/mcp/docs/repo/ricky0123/vad)
- ASR: [parakeet.js API](https://ysdede.github.io/parakeet.js/api/), [Parakeet streaming demo](https://huggingface.co/spaces/RobinsAIWorld/parakeet-v3-streaming/blob/main/README.md), [parakeet.js worker](https://huggingface.co/spaces/andito/parakeet-v3-streaming/blob/main/source/src/worker.js), [Parakeet v3 WebGPU model card](https://huggingface.co/striimit/parakeet-tdt-0.6b-v3-webgpu), [Transformers.js backend fallback](https://blog.logrocket.com/?p=214704), [auto-detect advice](https://dev.to/fzsheik/how-i-built-a-private-audio-transcription-tool-in-browser-using-transformersjs-1fl0)
- Diarization: [pyannote segmentation on Transformers.js](https://huggingface.co/onnx-community/pyannote-segmentation-3.0/discussions/1), [community-1 speaker models in ONNX](https://huggingface.co/daniel-g-c/scriba-models)
- Local LLM: [WebLLM hands-on](https://dev.to/creeta/qwen3-in-the-browser-zero-keys-webllm-0283-hands-on-3ai2), [LLM in a browser tab, 2026](https://pinggy.io/amp/blog/run_llm_in_browser_webgpu/), [local-first AI guide](https://www.sitepoint.com/local-first-ai-webgpu-chrome-guide/), [LLM sizes](https://web.dev/articles/llm-sizes?authuser=44), [tiny LLM in Next.js](https://dev.to/jtorchia/i-stuffed-a-tiny-llm-inside-a-nextjs-app-heres-what-i-learned-a2g)
- Storage: [SQLite Wasm persistence](https://sqlite.org/wasm/doc/trunk/persistence.md), [SQLite OPFS guide](https://blog.openreplay.com/sqlite-browser-opfs/)
- Compatibility: [browser captions tutorial](https://blog.openreplay.com/add-video-captions-ai-browser/), [WebGPU gotchas](https://dev.to/captionly/free-video-subtitles-in-seconds-no-signup-no-watermark-no-upload-2n36)
