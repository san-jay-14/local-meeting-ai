# Fixtures

Test recordings for measuring speech recognition. Audio files are git-ignored and never committed. Hand-corrected transcripts (`*.ref.txt`, added in step 0.10) are committed.

Use only audio you recorded yourself or have the right to use. If you record other people, get their consent.

Name each file as below. Any of `.wav`, `.mp3`, `.m4a`, `.webm` works, for example `01-clear-en.wav`.

| Name | What it is | Minimum length | How to produce it |
|---|---|---|---|
| `01-clear-en` | Clear English speech | 2 min | Read an article aloud close to the mic in a quiet room. |
| `02-indian-en` | Indian-accent English | 2 min | Same as above, spoken by an Indian-accent English speaker (you, or a friend who agrees). |
| `03-ta-or-hi` | Tamil or Hindi speech | 2 min | Read or talk in Tamil or Hindi. Pick whichever you can correct by ear later. |
| `04-two-person` | A real two-speaker conversation | 3 min | Record two people talking, taking turns. A phone placed between you works. |
| `05-noisy` | Speech in a noisy room | 2 min | Talk with a fan, traffic, a cafe or a TV on in the background. |
| `long-90min` | Any speech, 90 minutes or more | 90 min | A long recording of your own, or several shorter ones joined (see below). |

## Recording tips
- Windows: the Voice Recorder app saves `.m4a`. A phone voice memo app also works.
- Keep the files as they come. The conversion script handles any format ffmpeg can read.

## Joining several files into one (for `long-90min`)
1. Make a text file `list.txt`, one line per file: `file 'part1.m4a'`
2. Run: `ffmpeg -f concat -safe 0 -i list.txt -c copy long-90min.m4a`

## Converting to raw PCM
Decoding 90 minutes in the browser in one go is too big. Convert it once to raw 16 kHz mono 32-bit float samples instead:

```
node scripts/to-pcm.mjs fixtures/long-90min.m4a
```

This writes `fixtures/long-90min.f32` next to the input. That file is git-ignored too.
