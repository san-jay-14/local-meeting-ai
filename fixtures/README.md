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

## Where the current files came from
All from archive.org, downloaded and cut with ffmpeg. They are test data only and stay on this machine (git-ignored).

| File | Source item on archive.org | What was done |
|---|---|---|
| `01-clear-en.mp3` | `adventures_holmes`, LibriVox, "The Adventures of Sherlock Holmes", chapter 3 | 5 min, starting at 1:30 |
| `02-indian-en.m4a` | `lec-14-block-replacement-techniques-write-strategy-n-gg-uq-fr-xis`, NPTEL IIT Guwahati, "Tutorial 8 - Cache Optimization in gem5" | Audio track only, full 5 min |
| `03-ta-or-hi.mp3` | `dosakhiyan_2512_librivox`, LibriVox, Hindi, "Do Sakhiyan" by Premchand, chapter 1 | Whole chapter, 5 min 52 s |
| `04-two-person.mp3` | `BEALEArthur`, US Navy oral-history interview with Arthur G. Beale | 6 min, starting at 2:00 |
| `05-noisy.mp3` | Speech from `adventures_holmes` chapter 3 (4 min from 15:00) mixed with `aporee_38746_44264`, Perth Airport cafe ambience | Both loudness-matched, then the noise lowered 10 dB so speech is about 10 dB louder |
| `long-90min.mp3` | `adventures_holmes` chapter 1 (65 min) joined with the first 30 min of chapter 5 | 95 min total |

Caveats:
- `05-noisy` is a recording of real cafe noise mixed in by software, not speech recorded in a noisy room.
- `04-two-person` is an interview. The interviewer may speak much less than the other person.
- `03-ta-or-hi` is Hindi. Tamil is available on LibriVox (for example `tiruppavai_nr_librivox`) if you prefer it.
