import { marked } from 'marked'
import { convert as htmlToText } from 'html-to-text'

export const parsedNoteBodies = new Map<string, string>()

export const parseNoteBody = (noteBody: string) => {
  const htmlContent = marked.parse(noteBody) as string
  const strippedContent = htmlToText(htmlContent)
  return strippedContent
}

export const getParsedNoteBody = (noteBody: string) => {
  if (parsedNoteBodies.has(noteBody)) {
    return parsedNoteBodies.get(noteBody)
  }

  const parsed = parseNoteBody(noteBody)
  parsedNoteBodies.set(noteBody, parsed)
  return parsed
}

/** Returns the first index at or after `begin` that holds whitespace, or the end of the string. */
export function nextWhitespaceIndex(s: string, begin: number) {
  let i = begin
  while (i < s.length && !/\s/.test(s[i])) i++
  return Math.min(i, s.length)
}

/** Returns the start of the word containing `begin`, or 0 when there is no whitespace before it. */
export function previousWhitespaceIndex(s: string, begin: number) {
  let i = Math.max(begin, 0)
  while (i > 0 && !/\s/.test(s[i - 1])) i--
  return i
}
