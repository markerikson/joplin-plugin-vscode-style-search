import React, { CSSProperties, useContext, useMemo } from 'react'

import Expandable from './Expandable'
import Icon from './Icon'
import {
  NoteSearchListData,
  Item,
  isNoteItem,
  isFragmentItem,
  NoteItemData,
  FragmentItemData,
} from './NoteSearchListData'
import HighlightMatch from './HighlightMatch'
import { GenericListItemData } from './GenericList'

import styles from './ResultsListRow.module.css'
import { Folder } from 'src'

export const ITEM_SIZE = 20

export type ItemData = {
  listData: NoteSearchListData
  folders: Folder[]
  titlesOnly: boolean
  openNote: (noteId: string, line?: number) => void
}

export default function ResultsListItem({
  data,
  index,
  style,
}: {
  data: GenericListItemData<Item, ItemData>
  index: number
  style: CSSProperties
}) {
  const { itemData, listData: genericListData } = data

  const listData = genericListData as NoteSearchListData
  const { openNote, titlesOnly, folders } = itemData
  const { isCollapsed, result } = listData.getItemAtIndex(index)

  if (isNoteItem(result)) {
    return (
      <LocationRow
        index={index}
        isCollapsed={isCollapsed}
        listData={listData}
        titlesOnly={titlesOnly}
        result={result}
        folders={folders}
        style={style}
        openNote={openNote}
      />
    )
  } else if (isFragmentItem(result)) {
    return <MatchRow result={result} style={style} openNote={openNote} />
  } else {
    throw Error('Unexpected result type')
  }
}

function LocationRow({
  index,
  isCollapsed,
  listData,
  titlesOnly,
  result,
  folders,
  style,
  openNote,
}: {
  index: number
  isCollapsed: boolean
  listData: NoteSearchListData
  titlesOnly: boolean
  result: NoteItemData
  folders: Folder[]
  style: CSSProperties
  openNote: (noteId: string, line?: number) => void
}) {
  const { id, title, matchCount, note } = result

  const handleOpenNoteClicked = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    openNote(result.id)
  }

  const isExpandable = !titlesOnly && matchCount > 0
  const parentFolder = folders.find((folder) => folder.id === note.parent_id)
  const parentFolderTitle = parentFolder?.title ?? ''

  const noteHeaderContent = (
    <>
      <Icon className={styles.LocationIcon} type="file" />
      <div className={styles.Location} title={title}>
        {parentFolderTitle ? `${parentFolderTitle} > ` : null}
        {title}
      </div>
      {isExpandable ? (
        <div className={styles.Count}>({matchCount === 1 ? '1 match' : `${matchCount} matches`})</div>
      ) : null}

      <Icon className={styles.LocationIcon} type="open" title="Open Note" onClick={handleOpenNoteClicked} />
    </>
  )

  let rowContent = (
    <span className="inline-block">
      <span className={styles.LocationRow} onClick={handleOpenNoteClicked}>
        {noteHeaderContent}
      </span>
    </span>
  )

  if (isExpandable) {
    rowContent = (
      <Expandable
        children={null}
        header={noteHeaderContent}
        headerClassName={styles.LocationRow}
        key={id}
        onChange={(open) => listData.setCollapsed(index, !open)}
        open={!isCollapsed}
      />
    )
  }

  return <div style={style}>{rowContent}</div>
}

interface MatchRowProps {
  result: FragmentItemData
  style: CSSProperties
  openNote: (noteId: string, line?: number) => void
}

function MatchRow({ result, style, openNote }: MatchRowProps) {
  return (
    <div
      className={styles.MatchRow}
      onClick={() => {
        openNote(result.noteId, result.line)
      }}
      style={style}
    >
      <span className={styles.GroupLine}>&nbsp;&nbsp;</span>
      <HighlightMatch ranges={result.highlights} text={result.fragment} />
    </div>
  )
}
