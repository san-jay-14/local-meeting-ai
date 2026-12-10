import { wer } from './wer.ts'

const cases: [string, string, number][] = [
  ['the cat sat on the mat', 'the cat sat on the mat', 0],
  ['the cat sat', 'the cat sat down', 1 / 3],
  ['i like green tea', 'i love tea', 0.5],
  ['Hello, World!', 'hello world', 0],
  ['मैं घर जा रहा हूँ', 'मैं घर जा रहा हूं', 0.2],
  ['', '', 0],
  ['', 'hi', 1],
]

let failed = 0
for (const [reference, hypothesis, expected] of cases) {
  const actual = wer(reference, hypothesis)
  const ok = Math.abs(actual - expected) < 1e-9
  if (!ok) failed++
  console.log(`${ok ? 'PASS' : 'FAIL'}  "${reference}" vs "${hypothesis}"  expected ${expected}  got ${actual}`)
}

if (failed > 0) throw new Error(`${failed} WER check(s) failed`)
console.log('All WER checks passed')
