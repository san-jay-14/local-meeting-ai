import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { parse, join } from 'node:path'

const input = process.argv[2]
if (!input) {
  console.error('Usage: node scripts/to-pcm.mjs <input audio or video file>')
  process.exit(1)
}
if (!existsSync(input)) {
  console.error(`Input not found: ${input}`)
  process.exit(1)
}

const { dir, name } = parse(input)
const output = join(dir, `${name}.f32`)

// 16 kHz sample rate, 1 channel (mono), 32-bit float little-endian, no container header.
const result = spawnSync(
  'ffmpeg',
  ['-hide_banner', '-loglevel', 'error', '-y', '-i', input, '-ac', '1', '-ar', '16000', '-f', 'f32le', output],
  { stdio: 'inherit' },
)

if (result.error) {
  console.error(`Could not run ffmpeg: ${result.error.message}`)
  process.exit(1)
}
if (result.status !== 0) {
  console.error(`ffmpeg failed with exit code ${result.status}`)
  process.exit(1)
}
console.log(`Wrote ${output}`)
