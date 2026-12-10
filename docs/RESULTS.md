# Results

Measured numbers and decisions. Nothing here is a guess: every number comes from a check that was run.

## Hosts used
- archive.org (step 0.3): test audio fixtures, downloaded once with ffmpeg and curl from the command line. Not used by the app.

## WER

## Speed
- Converting the 95.1 minute fixture to raw 16 kHz mono float32 with `scripts/to-pcm.mjs` (ffmpeg) took about 3 seconds (step 0.3).

## Memory
- `long-90min` as raw 16 kHz mono float32: 365,231,264 bytes (365.2 MB) for 5,706.7 s of audio (step 0.3). Matches 16,000 samples per second x 4 bytes x seconds.

## Decisions
- Fixture `03-ta-or-hi` is Hindi. `05-noisy` is real cafe noise mixed into clean speech by software, not speech recorded in a noisy room (step 0.3).
