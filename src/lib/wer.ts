// Turn text into a list of comparable words.
function normalize(text: string): string[] {
  const cleaned = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return cleaned === '' ? [] : cleaned.split(' ')
}

// Word error rate = (substitutions + deletions + insertions) / reference word count.
export function wer(reference: string, hypothesis: string): number {
  const ref = normalize(reference)
  const hyp = normalize(hypothesis)

  if (ref.length === 0) return hyp.length === 0 ? 0 : 1

  // d[i][j] = fewest edits to turn the first i reference words into the first j hypothesis words.
  const d: number[][] = []
  for (let i = 0; i <= ref.length; i++) {
    d.push(new Array<number>(hyp.length + 1).fill(0))
    d[i][0] = i
  }
  for (let j = 0; j <= hyp.length; j++) d[0][j] = j

  for (let i = 1; i <= ref.length; i++) {
    for (let j = 1; j <= hyp.length; j++) {
      const cost = ref[i - 1] === hyp[j - 1] ? 0 : 1
      d[i][j] = Math.min(
        d[i - 1][j] + 1, // deletion: reference word is missing from the hypothesis
        d[i][j - 1] + 1, // insertion: hypothesis has an extra word
        d[i - 1][j - 1] + cost, // match (cost 0) or substitution (cost 1)
      )
    }
  }

  return d[ref.length][hyp.length] / ref.length
}
