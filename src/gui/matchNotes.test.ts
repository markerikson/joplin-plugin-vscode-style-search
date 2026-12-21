import { expect, test } from 'vitest'

import type { Folder, Note } from '../index'
import { matchNotes } from './matchNotes'
import { keywords } from './searchProcessing'

const folders: Folder[] = [{ id: 'f1', parent_id: '', title: 'Work' }]

const makeNote = (title: string, body: string): Note => ({
  id: title,
  title,
  body,
  parent_id: 'f1',
  body_html: '',
  created_time: 0,
  updated_time: 0,
  source: '',
})

const matchNote = (query: string, body: string, title = 'Untitled') =>
  matchNotes([makeNote(title, body)], keywords(query), folders, false)[0]

/** The matched text, as marked inside each match's own fragment. */
const matchedText = (query: string, body: string) =>
  (matchNote(query, body)?.matches ?? []).map(({ fragment, highlights }) =>
    highlights.map(({ start, end }) => fragment.slice(start, end)).join('|'),
  )

test('finds matches at the start of the text and of later lines', () => {
  expect(matchNote('term', 'term one\n\nterm two').matches).toEqual([
    { start: 0, end: 4, line: 0, fragment: 'term one', highlights: [{ start: 0, end: 4 }] },
    { start: 10, end: 14, line: 2, fragment: 'term two', highlights: [{ start: 0, end: 4 }] },
  ])
})

test('returns each match on a line, with every visible match highlighted', () => {
  const { matches } = matchNote('term', 'a term, a term')

  expect(matches.map(({ start }) => start)).toEqual([2, 10])
  expect(matchedText('term', 'a term, a term')).toEqual(['term|term', 'term|term'])
})

test('returns matches for several keywords in document order', () => {
  const { matches } = matchNote('blue red', 'red\n\nblue\n\nred')

  expect(matches.map(({ fragment }) => fragment)).toEqual(['red', 'blue', 'red'])
})

test.each([
  ['one keyword inside another', 'foo foobar', 'x foobar', ['foobar']],
  ['partly overlapping keywords', 'abc bcd', 'x abcd', ['abcd']],
  ['a repeated keyword', 'foo FOO', 'x foo', ['foo']],
])('merges %s into one match', (_name, query, body, expected) => {
  expect(matchedText(query, body)).toEqual(expected)
})

test('keeps notes that only match by title and drops notes that do not match', () => {
  const notes = [makeNote('Apple pie', 'nothing'), makeNote('Other', 'nothing')]

  expect(matchNotes(notes, keywords('apple'), folders, false)).toEqual([
    { note: notes[0], folderTitle: 'Work', titleMatches: [{ start: 0, end: 5 }], matches: [] },
  ])
})

test('titles-only mode keeps every note and ignores the body', () => {
  const notes = [makeNote('Apple', 'apple'), makeNote('Other', 'apple')]
  const matched = matchNotes(notes, keywords('apple'), folders, true)

  expect(matched.map(({ note, matches }) => [note.title, matches])).toEqual([
    ['Apple', []],
    ['Other', []],
  ])
})

test('applies title: and body: filters only to that part of the note', () => {
  expect(matchNote('title:apple', 'apple', 'Apple').matches).toEqual([])
  expect(matchNote('title:apple', 'apple', 'Other')).toBeUndefined()
  expect(matchNote('body:apple', 'apple', 'Apple')).toMatchObject({ titleMatches: [], matches: [{ start: 0 }] })
})

test.each(['c++', 'foo(', 'a.b', '[x]', 'a|b', '$5', 'back\\slash', 'x^2'])('matches %s literally', (query) => {
  expect(matchedText(query, `aab cc foo axb x 5 \`${query}\` end`)).toEqual([query])
})

test.each([
  ['trailing', 'gre*', 'a green, grey', ['green|grey', 'green|grey']],
  ['leading', '*een', 'a green', ['een']],
  ['middle', 'g*n', 'a green, go on', ['green']],
  ['inside a phrase', '"red gre*"', 'a red green', ['red green']],
])('supports a %s wildcard', (_name, query, body, expected) => {
  expect(matchedText(query, body)).toEqual(expected)
})

test('ignores a query that is only wildcards', () => {
  expect(matchNote('* **', 'some text')).toBeUndefined()
})

test('matches a quoted phrase, not its separate words', () => {
  expect(matchedText('"red blue"', 'red green\n\na red blue')).toEqual(['red blue'])
})

test('matches a phrase that wraps onto the next line and shows it on one row', () => {
  const [match] = matchNote('"red blue"', 'before red<br>blue after').matches

  expect(match).toMatchObject({ line: 0, fragment: 'before red blue after', highlights: [{ start: 7, end: 15 }] })
})

test('trims long lines to whole words around the match', () => {
  const [match] = matchNote('term', 'one two three four five six term seven eight nine ten eleven').matches

  expect(match.fragment).toBe('three four five six term seven eight nine')
})

test('keeps an early match inside its fragment on a long line', () => {
  const [match] = matchNote('term', 'a term followed by many other words on the line').matches

  expect(match.fragment.slice(match.highlights[0].start, match.highlights[0].end)).toBe('term')
})
