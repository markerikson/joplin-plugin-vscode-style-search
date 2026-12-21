import { ReactNode } from 'react'

import type { MatchRange } from './findMatches'

import styles from './HighlightMatch.module.css'

export default function HighlightMatch({ ranges, text }: { ranges: MatchRange[]; text: string }) {
  const children: ReactNode[] = []
  let position = 0

  for (const { start, end } of ranges) {
    if (start > position) {
      children.push(<span key={children.length}>{text.slice(position, start)}</span>)
    }
    children.push(
      <mark className={styles.Match} key={children.length}>
        {text.slice(start, end)}
      </mark>,
    )
    position = end
  }
  if (position < text.length) {
    children.push(<span key={children.length}>{text.slice(position)}</span>)
  }

  return <>{children}</>
}
