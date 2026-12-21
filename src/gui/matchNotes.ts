import indexToPosition from 'index-to-position'

import type { Folder, Note } from '../index'
import { findMatches, MatchRange } from './findMatches'
import { getParsedNoteBody, nextWhitespaceIndex, previousWhitespaceIndex } from './noteParsings'
import type { ComplexTerm } from './searchProcessing'

const CONTEXT_LENGTH = 15

/** One match in the plain text of a note body. `start` and `end` are offsets into that text. */
export interface NoteMatch extends MatchRange {
  line: number
  fragment: string
  /** Every match visible in the fragment, as offsets into the fragment. */
  highlights: MatchRange[]
}

export interface MatchedNote {
  note: Note
  folderTitle: string
  titleMatches: MatchRange[]
  matches: NoteMatch[]
}

function toPatterns(terms: ComplexTerm[], field: 'title' | 'body') {
  return terms
    .filter((term) => term.valueRegex && (term.field === '_' || term.field === field))
    .map((term) => new RegExp(term.valueRegex, 'gi'))
}

function describeMatch(text: string, ranges: MatchRange[], index: number): NoteMatch {
  const { start, end } = ranges[index]
  const lineStart = text.lastIndexOf('\n', start) + 1
  const nextNewline = text.indexOf('\n', end)
  const lineEnd = nextNewline < 0 ? text.length : nextNewline

  const fragmentStart = Math.max(lineStart, previousWhitespaceIndex(text, start - CONTEXT_LENGTH))
  const fragmentEnd = Math.min(lineEnd, nextWhitespaceIndex(text, end + CONTEXT_LENGTH))

  let first = index
  while (first > 0 && ranges[first - 1].end > fragmentStart) first--
  let last = index
  while (last < ranges.length - 1 && ranges[last + 1].start < fragmentEnd) last++

  return {
    start,
    end,
    line: indexToPosition(text, start).line,
    // A quoted phrase can continue on the next line, but the fragment is shown on one row.
    fragment: text.slice(fragmentStart, fragmentEnd).replace(/[\r\n]/g, ' '),
    highlights: ranges.slice(first, last + 1).map((range) => ({
      start: Math.max(range.start, fragmentStart) - fragmentStart,
      end: Math.min(range.end, fragmentEnd) - fragmentStart,
    })),
  }
}

/** Finds every match in each note, dropping notes where neither the title nor the body matches. */
export function matchNotes(notes: Note[], terms: ComplexTerm[], folders: Folder[], titlesOnly: boolean): MatchedNote[] {
  const titlePatterns = toPatterns(terms, 'title')
  const bodyPatterns = titlesOnly ? [] : toPatterns(terms, 'body')
  const folderTitles = new Map(folders.map((folder) => [folder.id, folder.title]))

  return notes
    .map((note) => {
      const text = bodyPatterns.length ? getParsedNoteBody(note.body) : ''
      const ranges = findMatches(text, bodyPatterns)

      return {
        note,
        folderTitle: folderTitles.get(note.parent_id) ?? '',
        titleMatches: findMatches(note.title, titlePatterns),
        matches: ranges.map((_, index) => describeMatch(text, ranges, index)),
      }
    })
    .filter(({ titleMatches, matches }) => titlesOnly || titleMatches.length > 0 || matches.length > 0)
}
