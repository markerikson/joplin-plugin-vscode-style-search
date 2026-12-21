// @vitest-environment jsdom
import type { ReactNode } from 'react'
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, test, vi } from 'vitest'

import type { Folder, Note } from '../index'

vi.mock('react-virtualized-auto-sizer', () => ({
  default: ({ children }: { children: (size: { height: number; width: number }) => ReactNode }) =>
    children({ height: 2000, width: 500 }),
}))

interface RpcRequest {
  id: string
  method: string
  params: { searchText: string; titlesOnly: boolean }[]
}

let requests: RpcRequest[] = []
let sendToPanel: (event: { message: unknown }) => void

const folders: Folder[] = [
  { id: 'f1', parent_id: '', title: 'Work' },
  { id: 'f2', parent_id: '', title: 'Home' },
]

const makeNote = (id: string, title: string, body: string, overrides: Partial<Note> = {}): Note => ({
  id,
  title,
  body,
  parent_id: 'f1',
  body_html: '',
  created_time: 0,
  updated_time: 0,
  source: '',
  ...overrides,
})

const sendPayload = async (payload: object) => {
  await act(async () => {
    sendToPanel({
      message: { type: '@channel-rpc/RESPONSE', channelId: 'channel-1', payload: { jsonrpc: '2.0', ...payload } },
    })
  })
}

const respond = (request: RpcRequest, notes: Note[]) => sendPayload({ id: request.id, result: { notes, folders } })

const typeQuery = (value: string) =>
  fireEvent.change(screen.getByPlaceholderText('Enter text to search for'), { target: { value } })

const requestFor = async (searchText: string) =>
  waitFor(() => {
    const request = requests.filter((r) => r.params[0].searchText === searchText).at(-1)
    expect(request).toBeDefined()
    return request
  })

const search = async (searchText: string, notes: Note[]) => {
  typeQuery(searchText)
  await respond(await requestFor(searchText), notes)
}

const rowElements = () =>
  Array.from(document.querySelectorAll<HTMLElement>('div')).filter((div) => div.style.position === 'absolute')
const rows = () => rowElements().map((row) => row.textContent.replace(/\u00a0/g, ' ').trim())
const highlights = () => Array.from(document.querySelectorAll('mark'), (mark) => mark.textContent)
const toggle = (title: string) => {
  const row = rowElements().find((r) => r.textContent.includes(title))
  return row.querySelector<HTMLElement>('[role="button"]')
}
const chooseSort = (value: string) => fireEvent.change(screen.getAllByRole('combobox')[0], { target: { value } })

const twoNotes = [
  makeNote('a', 'Apple', 'say term one\n\nsay term two'),
  makeNote('b', 'Banana', 'say term three', { parent_id: 'f2' }),
]
const appleRow = 'Work > Apple(2 matches)'
const bananaRow = 'Home > Banana(1 match)'

beforeEach(async () => {
  vi.resetModules()
  requests = []
  document.body.innerHTML = '<div id="root"></div>'
  document.documentElement.style.backgroundColor = 'rgb(10, 10, 10)'
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('webviewApi', {
    postMessage: async (message: { payload: RpcRequest }) => {
      requests.push(message.payload)
    },
    onMessage: (listener: typeof sendToPanel) => {
      sendToPanel = listener
    },
  })
  await act(async () => {
    await import('./index')
  })
})

describe('searching', () => {
  test('sends one request after typing stops', async () => {
    typeQuery('t')
    typeQuery('te')
    typeQuery('term')
    await requestFor('term')

    expect(requests.map((r) => r.params[0].searchText)).toEqual(['term'])
  })

  test('ignores a slow response to an older query', async () => {
    typeQuery('first')
    const first = await requestFor('first')
    typeQuery('second')
    const second = await requestFor('second')

    await respond(second, [makeNote('new', 'New', 'the second thing')])
    await respond(first, [makeNote('old', 'Old', 'the first thing')])

    expect(rows()).toEqual(['Work > New(1 match)', 'the second thing'])
  })

  test('shows an error for a failed search and recovers on the next one', async () => {
    typeQuery('broken')
    const request = await requestFor('broken')
    await sendPayload({ id: request.id, error: { code: -32603, message: 'Internal error' } })

    expect(screen.getByRole('alert').textContent).toBe('Search failed: Internal error')

    await search('term', twoNotes)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(rows()).toHaveLength(5)
  })

  test('sorts by updated time', async () => {
    await search('term', [
      makeNote('a', 'Older', 'say term', { updated_time: 100 }),
      makeNote('b', 'Newer', 'say term', { updated_time: 200 }),
    ])
    chooseSort('Updated')

    expect(rows().filter((row) => row.startsWith('Work'))).toEqual(['Work > Newer(1 match)', 'Work > Older(1 match)'])
  })
})

describe('matches', () => {
  test('finds matches at the start of a line and several on one line', async () => {
    await search('term', [makeNote('a', 'Apple', 'term then another term')])

    expect(rows()[0]).toBe('Work > Apple(2 matches)')
    expect(screen.getByText('2 matches in 1 notes')).toBeTruthy()
  })

  test('shows a note that only matches by title, without fragments', async () => {
    await search('apple', [makeNote('a', 'Apple', 'nothing here')])

    expect(rows()).toEqual(['Work > Apple'])
    expect(toggle('Apple')).toBeNull()
    expect(screen.getByText('0 matches in 1 notes')).toBeTruthy()
  })

  test('treats special characters as plain text', async () => {
    await search('c++', [makeNote('a', 'Languages', 'I like c++ and cc')])

    expect(highlights()).toEqual(['c++'])
  })

  test.each([
    ['several words', 'red blue', ['red', 'blue']],
    ['a quoted phrase', '"red and blue"', ['red and blue']],
    ['a wildcard', 'gre*', ['green']],
    ['a filter', 'notebook:Work green', ['green']],
  ])('highlights %s', async (_name, query, expected) => {
    await search(query, [makeNote('a', 'Colors', 'x red and blue\n\nx green')])

    expect([...new Set(highlights())]).toEqual(expected)
  })
})

describe('collapse and expand', () => {
  test('collapses all, then expands one note', async () => {
    await search('term', twoNotes)
    fireEvent.click(screen.getByTitle('Collapse All'))
    expect(rows()).toEqual([appleRow, bananaRow])

    fireEvent.click(toggle('Banana'))
    expect(rows()).toEqual([appleRow, bananaRow, 'say term three'])

    fireEvent.click(toggle('Apple'))
    expect(rows()).toHaveLength(5)
  })

  test('expands all after a partial collapse', async () => {
    await search('term', twoNotes)
    fireEvent.click(toggle('Apple'))
    expect(rows()).toEqual([appleRow, bananaRow, 'say term three'])

    fireEvent.click(screen.getByTitle('Expand All'))
    expect(rows()).toEqual([appleRow, 'say term one', 'say term two', bananaRow, 'say term three'])
  })

  test('keeps collapsed notes collapsed when the sort changes', async () => {
    await search('term', twoNotes)
    fireEvent.click(toggle('Apple'))
    chooseSort('Folder Name')
    expect(rows()).toEqual([appleRow, bananaRow, 'say term three'])

    fireEvent.change(screen.getAllByRole('combobox')[1], { target: { value: 'Ascending' } })
    expect(rows()).toEqual([bananaRow, 'say term three', appleRow])

    fireEvent.click(screen.getByTitle('Collapse All'))
    chooseSort('Relevance')
    expect(rows()).toEqual([appleRow, bananaRow])
  })

  test('starts a new search fully expanded', async () => {
    await search('term', twoNotes)
    fireEvent.click(screen.getByTitle('Collapse All'))
    await search('say', twoNotes)

    expect(rows()).toHaveLength(5)
  })

  test('collapses and expands around notes without fragments', async () => {
    await search('term', [makeNote('t', 'Term title', 'nothing here'), ...twoNotes])
    fireEvent.click(screen.getByTitle('Collapse All'))
    expect(rows()).toEqual(['Work > Term title', appleRow, bananaRow])

    fireEvent.click(toggle('Apple'))
    expect(rows()).toEqual(['Work > Term title', appleRow, 'say term one', 'say term two', bananaRow])
  })

  test('titles-only results are unaffected by the buttons', async () => {
    fireEvent.click(screen.getByRole('checkbox'))
    await search('a', twoNotes)
    expect(requests.at(-1).params[0].titlesOnly).toBe(true)

    fireEvent.click(screen.getByTitle('Collapse All'))
    fireEvent.click(screen.getByTitle('Expand All'))
    expect(rows()).toEqual(['Work > Apple', 'Home > Banana'])
  })

  test('keeps keyboard focus on a note toggled from the keyboard', async () => {
    await search('term', twoNotes)
    toggle('Apple').focus()

    fireEvent.keyDown(document.activeElement, { key: 'Enter' })
    expect(rows()).toHaveLength(3)
    expect(document.activeElement).toBe(toggle('Apple'))

    fireEvent.keyDown(document.activeElement, { key: ' ' })
    expect(rows()).toHaveLength(5)
  })
})
