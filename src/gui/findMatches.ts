export interface MatchRange {
  start: number
  end: number
}

/** Returns the ranges matched by any of the patterns, in text order, with overlapping ranges merged. */
export function findMatches(text: string, patterns: RegExp[]): MatchRange[] {
  const found = patterns
    .flatMap((pattern) =>
      Array.from(text.matchAll(pattern), (match) => ({ start: match.index, end: match.index + match[0].length })),
    )
    .sort((a, b) => a.start - b.start)

  const merged: MatchRange[] = []
  for (const range of found) {
    const previous = merged[merged.length - 1]
    if (previous && range.start < previous.end) {
      previous.end = Math.max(previous.end, range.end)
    } else {
      merged.push(range)
    }
  }
  return merged
}
