import { expect, test, vi } from 'vitest'

import type { Note } from '../index'
import type { MatchedNote } from './matchNotes'
import { flattenMatchedNotes, NoteSearchListData } from './NoteSearchListData'

const makeMatchedNote = (id: string, matchCount: number): MatchedNote => ({
  note: { id, title: id } as Note,
  folderTitle: '',
  titleMatches: [],
  matches: Array.from({ length: matchCount }, (_, line) => ({ start: 0, end: 1, line, fragment: 'x', highlights: [] })),
})

const visibleIds = (listData: NoteSearchListData) =>
  Array.from({ length: listData.getItemCount() }, (_, index) => listData.getItemAtIndex(index).result.id)

const notes = [makeMatchedNote('a', 2), makeMatchedNote('empty', 0), makeMatchedNote('b', 1)]

test('collapses all, then expands one note by its visible index', () => {
  const listData = new NoteSearchListData(flattenMatchedNotes(notes))
  listData.setAllCollapsed()
  expect(visibleIds(listData)).toEqual(['a', 'empty', 'b'])

  listData.setCollapsed(2, false)
  expect(visibleIds(listData)).toEqual(['a', 'empty', 'b', 'b-0'])
  expect(listData.getItemAtIndex(0).isCollapsed).toBe(true)
  expect(listData.getItemAtIndex(2).isCollapsed).toBe(false)
})

test('expands all after a partial collapse and notifies the list', () => {
  const listData = new NoteSearchListData(flattenMatchedNotes(notes))
  listData.setCollapsed(0, true)
  const onInvalidate = vi.fn()
  listData.addListener('invalidate', onInvalidate)

  listData.setAllExpanded()

  expect(onInvalidate).toHaveBeenCalledTimes(1)
  expect(visibleIds(listData)).toEqual(['a', 'a-0', 'a-1', 'empty', 'b', 'b-0'])
})

test('keeps notes collapsed when the results are reordered', () => {
  const collapsedNoteIds = new Set<string>()
  new NoteSearchListData(flattenMatchedNotes(notes), collapsedNoteIds).setCollapsed(0, true)

  const reordered = new NoteSearchListData(flattenMatchedNotes([...notes].reverse()), collapsedNoteIds)

  expect(visibleIds(reordered)).toEqual(['b', 'b-0', 'empty', 'a'])
})
