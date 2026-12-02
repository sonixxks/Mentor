import type { ReactNode } from 'react'
import styles from './Markdown.module.css'

type Block =
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'list'; ordered: boolean; items: string[] }
  | { kind: 'checks'; items: { text: string; done: boolean; line: number }[] }

const INLINE = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)\s]+\))/g

function inline(text: string): ReactNode[] {
  return text.split(INLINE).map((part, index) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return <code key={index}>{part.slice(1, -1)}</code>
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={index}>{part.slice(2, -2)}</strong>
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return <em key={index}>{part.slice(1, -1)}</em>
    }
    const link = part.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/)
    if (link) {
      const safe = /^https?:\/\//.test(link[2]) ? link[2] : `https://${link[2]}`
      return (
        <a key={index} href={safe} target="_blank" rel="noreferrer">
          {link[1]}
        </a>
      )
    }
    return part
  })
}

function parse(source: string): Block[] {
  const blocks: Block[] = []
  source.split('\n').forEach((raw, line) => {
    const text = raw.trimEnd()
    const last = blocks[blocks.length - 1]
    const heading = text.match(/^(#{1,3})\s+(.*)$/)
    const check = text.match(/^\s*[-*]\s+\[( |x|X)\]\s+(.*)$/)
    const bullet = text.match(/^\s*[-*]\s+(.*)$/)
    const numbered = text.match(/^\s*\d+[.)]\s+(.*)$/)

    if (!text.trim()) return
    if (heading) {
      blocks.push({ kind: 'heading', level: heading[1].length, text: heading[2] })
    } else if (check) {
      const item = { text: check[2], done: check[1] !== ' ', line }
      if (last?.kind === 'checks') last.items.push(item)
      else blocks.push({ kind: 'checks', items: [item] })
    } else if (bullet || numbered) {
      const ordered = Boolean(numbered)
      const value = (numbered ?? bullet)![1]
      if (last?.kind === 'list' && last.ordered === ordered) last.items.push(value)
      else blocks.push({ kind: 'list', ordered, items: [value] })
    } else if (last?.kind === 'paragraph' && source.split('\n')[line - 1]?.trim()) {
      last.text += ` ${text.trim()}`
    } else {
      blocks.push({ kind: 'paragraph', text: text.trim() })
    }
  })
  return blocks
}

type MarkdownProps = {
  source: string
  onToggle?: (line: number) => void
}

export function Markdown({ source, onToggle }: MarkdownProps) {
  const blocks = parse(source)

  if (blocks.length === 0) return <p className={styles.empty}>Заметка пока пустая.</p>

  return (
    <div className={styles.markdown}>
      {blocks.map((block, index) => {
        if (block.kind === 'heading') {
          const Tag = block.level === 1 ? 'h2' : block.level === 2 ? 'h3' : 'h4'
          return <Tag key={index}>{inline(block.text)}</Tag>
        }
        if (block.kind === 'list') {
          const List = block.ordered ? 'ol' : 'ul'
          return (
            <List key={index}>
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>{inline(item)}</li>
              ))}
            </List>
          )
        }
        if (block.kind === 'checks') {
          return (
            <div key={index} className={styles.checks}>
              {block.items.map((item) => (
                <label key={item.line} className={styles.check}>
                  <input
                    type="checkbox"
                    checked={item.done}
                    disabled={!onToggle}
                    onChange={() => onToggle?.(item.line)}
                  />
                  <span className={item.done ? styles.done : ''}>{inline(item.text)}</span>
                </label>
              ))}
            </div>
          )
        }
        return <p key={index}>{inline(block.text)}</p>
      })}
    </div>
  )
}
