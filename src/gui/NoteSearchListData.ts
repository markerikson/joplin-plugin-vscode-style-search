import type { Note } from '../index'
import { assert } from '../shared/assert'

import type { MatchRange } from './findMatches'
import { GenericListData } from './GenericListData'
import type { MatchedNote } from './matchNotes'

export type NoteItemData = {
  type: 'note'
  id: string
  note: Note
  title: string
  matchCount: number
}

export type FragmentItemData = {
  type: 'fragment'
  id: string
  noteId: string
  fragment: string
  highlights: MatchRange[]
  line: number
}

export type NoteSearchItemData = NoteItemData | FragmentItemData

export type Item = {
  isCollapsed: boolean
  result: NoteSearchItemData
}

export const isNoteItem = (item: NoteSearchItemData): item is NoteItemData => {
  return item.type === 'note'
}

export const isFragmentItem = (item: NoteSearchItemData): item is FragmentItemData => {
  return item.type === 'fragment'
}

export function flattenMatchedNotes(matchedNotes: MatchedNote[]): NoteSearchItemData[] {
  return matchedNotes.flatMap(({ note, matches }): NoteSearchItemData[] => [
    { type: 'note', id: note.id, note, title: note.title, matchCount: matches.length },
    ...matches.map(({ fragment, highlights, line }, index): FragmentItemData => {
      return { type: 'fragment', id: `${note.id}-${index}`, noteId: note.id, fragment, highlights, line }
    }),
  ])
}

export class NoteSearchListData extends GenericListData<Item> {
  private collapsedNoteIds: Set<string>
  private orderedResults: NoteSearchItemData[]
  private visibleResults: NoteSearchItemData[]

  /** Pass the same `collapsedNoteIds` to a new instance to keep notes collapsed when the results are reordered. */
  constructor(orderedResults: NoteSearchItemData[], collapsedNoteIds: Set<string> = new Set()) {
    super()

    this.orderedResults = orderedResults
    this.collapsedNoteIds = collapsedNoteIds
    this.updateVisibleResults()
  }

  setCollapsed(index: number, collapsed: boolean) {
    const { isCollapsed, result } = this.getItemAtIndex(index)
    if (!isNoteItem(result) || isCollapsed === collapsed) {
      return
    }

    if (collapsed) {
      this.collapsedNoteIds.add(result.id)
    } else {
      this.collapsedNoteIds.delete(result.id)
    }

    this.updateVisibleResults()
  }

  setAllCollapsed() {
    for (const result of this.orderedResults) {
      if (isNoteItem(result) && result.matchCount > 0) {
        this.collapsedNoteIds.add(result.id)
      }
    }

    this.updateVisibleResults()
  }

  setAllExpanded() {
    this.collapsedNoteIds.clear()
    this.updateVisibleResults()
  }

  private updateVisibleResults() {
    this.visibleResults = this.orderedResults.filter(
      (result) => isNoteItem(result) || !this.collapsedNoteIds.has(result.noteId),
    )
    this.invalidate()
  }

  protected getItemAtIndexImplementation(index: number): Item {
    const result = this.visibleResults[index]
    assert(result, `No result found at index ${index}`)

    return {
      isCollapsed: isNoteItem(result) && this.collapsedNoteIds.has(result.id),
      result,
    }
  }

  protected getItemCountImplementation(): number {
    return this.visibleResults.length
  }
}
