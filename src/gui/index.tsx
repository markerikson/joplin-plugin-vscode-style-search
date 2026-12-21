import * as React from 'react'
import { useState, useLayoutEffect, useRef, useMemo } from 'react'
import * as ReactDOM from 'react-dom/client'

import { useAsync, useDebounce } from 'react-use'
import classnames from 'classnames'
import orderBy from 'lodash/orderBy'

import { ChannelClient, ChannelErrors, PostMessageTarget } from '../shared/channelRpc'

import type { Folder, HandlerType } from '../index'

import './tailwind.css'
import './variables.css'
import searchStyles from './SearchFiles.module.css'
import { keywords } from './searchProcessing'
import { MatchedNote, matchNotes } from './matchNotes'
import { flattenMatchedNotes, isFragmentItem, NoteSearchListData } from './NoteSearchListData'
import ResultsList from './ResultsList'
import { FilterButton } from './FilterButton'

const target: PostMessageTarget = {
  postMessage: async (message: any) => {
    webviewApi.postMessage(message)
  },
  onMessage(listener) {
    webviewApi.onMessage((originalMessage) => {
      listener({ source: target, data: originalMessage.message })
    })
  },
}

function parseColor(input: string) {
  // const div = document.createElement('div')
  // div.style.color = input
  // const actualColor = getComputedStyle(div).color=
  const m = input.match(/^rgba?\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+),?\s*(\d+)?\)$/i)
  if (m) return [m[1], m[2], m[3]]
  else throw new Error('Colour ' + input + ' could not be parsed.')
}

// Create a ChannelClient instance
const client = new ChannelClient<HandlerType>({
  target,
  channelId: 'channel-1',
  timeout: 10000,
})

const SEARCH_DEBOUNCE_MS = 250

interface SearchOutcome {
  searchText: string
  titlesOnly: boolean
  matchedNotes: MatchedNote[]
  folders: Folder[]
  errorMessage?: string
}

const NO_RESULTS: MatchedNote[] = []

async function runSearch(searchText: string, titlesOnly: boolean): Promise<SearchOutcome> {
  const outcome: SearchOutcome = { searchText, titlesOnly, matchedNotes: NO_RESULTS, folders: [] }
  if (!searchText.trim()) {
    return outcome
  }

  try {
    const { notes, folders } = await client.stub.search({ searchText, titlesOnly })
    return { ...outcome, folders, matchedNotes: matchNotes(notes, keywords(searchText), folders, titlesOnly) }
  } catch (error) {
    // Errors sent over the RPC channel are plain objects, not Error instances.
    return { ...outcome, errorMessage: (error as { message?: string })?.message ?? 'Unknown error' }
  }
}

enum SortType {
  Relevance = 'Relevance',
  Updated = 'Updated',
  Matches = 'Matches',
  NoteName = 'Note Name',
  FolderName = 'Folder Name',
}

enum SortDirection {
  Ascending = 'Ascending',
  Descending = 'Descending',
}

function App() {
  const [searchText, setSearchText] = useState('')
  const [titlesOnly, setTitlesOnly] = useState(false)
  const [sortType, setSortType] = useState(SortType.Relevance)
  const [sortDirection, setSortDirection] = useState(SortDirection.Descending)

  const [debouncedText, setDebouncedText] = useState(searchText)
  useDebounce(() => setDebouncedText(searchText), SEARCH_DEBOUNCE_MS, [searchText])

  const { value: outcome } = useAsync(() => runSearch(debouncedText, titlesOnly), [debouncedText, titlesOnly])
  const searchResults = outcome?.searchText === searchText && outcome.titlesOnly === titlesOnly ? outcome : null

  const matchedNotes = searchResults?.matchedNotes ?? NO_RESULTS

  const collapsedNoteIds = useMemo(() => new Set<string>(), [matchedNotes])

  const [listData, results] = useMemo(() => {
    let sortedNotes = matchedNotes
    const direction = sortDirection === SortDirection.Ascending ? 'asc' : 'desc'
    const sortValues: Record<Exclude<SortType, SortType.Relevance>, (matchedNote: MatchedNote) => string | number> = {
      [SortType.FolderName]: ({ folderTitle }) => folderTitle,
      [SortType.NoteName]: ({ note }) => note.title,
      [SortType.Matches]: ({ matches }) => matches.length,
      [SortType.Updated]: ({ note }) => note.updated_time,
    }

    if (sortType !== SortType.Relevance) {
      sortedNotes = orderBy(matchedNotes, sortValues[sortType], [direction])
    }

    const flattenedResults = flattenMatchedNotes(sortedNotes)
    return [new NoteSearchListData(flattenedResults, collapsedNoteIds), flattenedResults] as const
  }, [matchedNotes, collapsedNoteIds, sortType, sortDirection])

  const handleChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const { value } = e.target
    setSearchText(value)
  }

  const handleTitlesOnlyChanged = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { checked } = e.target
    setTitlesOnly(checked)
  }

  const inputRef = useRef<HTMLInputElement>(null)
  const initializedRef = useRef(false)

  useLayoutEffect(() => {
    if (initializedRef.current) {
      return
    }
    initializedRef.current = true

    // Horribly hacky attempt to figure out what the current theme is
    // This will not scale, but I can't find an immediate way to query Joplin's theme settings

    const computedStyle = window.getComputedStyle(document.documentElement)

    const backgroundColor = computedStyle.getPropertyValue('background-color')

    const parsedColor = parseColor(backgroundColor)

    let themeColor = 'theme-dark'
    if (parsedColor[0] === '0' && parsedColor[1] === '0' && parsedColor[2] === '0') {
      themeColor = 'theme-light'
    }

    document.documentElement.classList.add(themeColor)
  }, [])

  useLayoutEffect(() => {
    inputRef.current?.focus()
  }, [])

  let rendered: React.ReactNode = null

  if (!searchText.trim()) {
    rendered = 'Enter a search term'
  } else if (!searchResults) {
    rendered = 'Loading...'
  } else if (searchResults.errorMessage) {
    rendered = <div role="alert">Search failed: {searchResults.errorMessage}</div>
  } else if (matchedNotes.length === 0) {
    rendered = 'No results found'
  } else {
    const totalMatches = results.filter((r) => isFragmentItem(r)).length
    // https://flowbite.com/docs/forms/select/
    const selectClassname =
      'bg-gray-50 border border-gray-300 text-gray-900 text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block w-full p-1 dark:bg-gray-700 dark:border-gray-600 dark:placeholder-gray-400 dark:text-white dark:focus:ring-blue-500 dark:focus:border-blue-500 min-w-28'

    rendered = (
      <>
        <div className="flex justify-between">
          <h3 className="mb-2 text-lg font-bold">Results</h3>
          <div className="flex">
            <select
              value={sortType}
              onChange={(e) => setSortType(e.target.value as SortType)}
              className={selectClassname}
            >
              <option value={SortType.Relevance}>Relevance</option>
              <option value={SortType.Matches}>Matches</option>
              <option value={SortType.NoteName}>Note Name</option>
              <option value={SortType.FolderName}>Folder Name</option>
              <option value={SortType.Updated}>Updated</option>
            </select>
            <select
              value={sortDirection}
              onChange={(e) => setSortDirection(e.target.value as SortDirection)}
              disabled={sortType === SortType.Relevance}
              className={selectClassname}
            >
              <option value={SortDirection.Ascending}>Ascending</option>
              <option value={SortDirection.Descending}>Descending</option>
            </select>
            <FilterButton
              active={false}
              toggle={() => listData.setAllCollapsed()}
              icon="collapse"
              tooltip="Collapse All"
            />
            <FilterButton active={false} toggle={() => listData.setAllExpanded()} icon="expand" tooltip="Expand All" />
          </div>
        </div>

        <div className="mb-1">
          {totalMatches} matches in {matchedNotes.length} notes
        </div>
        <div className="grow">
          <ResultsList
            results={results}
            folders={searchResults.folders}
            listData={listData}
            titlesOnly={titlesOnly}
            status="resolved"
            openNote={async (id, line?: number) => {
              await client.stub.openNote(id, line)
            }}
          />
        </div>
      </>
    )
  }

  return (
    <div className={searchStyles.SearchFiles}>
      <h1 className="mb-2 text-lg font-bold">Joplin VS Code-style Search Plugin</h1>
      <div className="border rounded-sm border-gray-200 m-1 p-1">
        <div className={classnames(searchStyles.InputWrapper, 'mb-2')}>
          <input
            type="text"
            className={classnames(searchStyles.Input, 'px-1')}
            onChange={handleChange}
            value={searchText}
            placeholder="Enter text to search for"
            ref={inputRef}
          />
        </div>
        <div className="mb-1 p-2">
          <label>
            <input type="checkbox" checked={titlesOnly} onChange={handleTitlesOnlyChanged} className="mr-1"></input>
            Search in titles only{' '}
          </label>
        </div>
      </div>

      {rendered}
    </div>
  )
}

const root = ReactDOM.createRoot(document.getElementById('root'))

root.render(<App />)
