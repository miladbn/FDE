import { useEffect, type ReactNode } from 'react'

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">✕</button>
        </header>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  )
}

/** Renders the small Markdown subset the tutor uses, as React elements (no raw HTML). */
export function Markdown({ text }: { text: string }) {
  const parts = text.split(/```/)
  return (
    <div className="md">
      {parts.map((part, i) => {
        if (i % 2 === 1) {
          const nl = part.indexOf('\n')
          const code = nl === -1 ? part : part.slice(nl + 1)
          return <pre key={i}><code>{code.replace(/\n$/, '')}</code></pre>
        }
        return <Blocks key={i} text={part} />
      })}
    </div>
  )
}

function Blocks({ text }: { text: string }) {
  const out: ReactNode[] = []
  let list: string[] = []
  let ordered = false
  const flush = () => {
    if (!list.length) return
    const items = list.map((l, i) => <li key={i}><Inline text={l} /></li>)
    out.push(ordered ? <ol key={out.length}>{items}</ol> : <ul key={out.length}>{items}</ul>)
    list = []
  }
  for (const raw of text.split('\n')) {
    const line = raw.trimEnd()
    const bullet = line.match(/^\s*[-*]\s+(.*)/)
    const num = line.match(/^\s*\d+[.)]\s+(.*)/)
    if (bullet || num) {
      if (list.length && ordered !== !!num) flush()
      ordered = !!num
      list.push((bullet ?? num)![1])
      continue
    }
    flush()
    if (!line.trim()) continue
    const h = line.match(/^#{1,6}\s+(.*)/)
    if (h) out.push(<p key={out.length} className="md-h"><Inline text={h[1]} /></p>)
    else out.push(<p key={out.length}><Inline text={line} /></p>)
  }
  flush()
  return <>{out}</>
}

function Inline({ text }: { text: string }) {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
  return (
    <>
      {tokens.map((t, i) =>
        t.startsWith('**') && t.endsWith('**') && t.length > 4 ? <strong key={i}>{t.slice(2, -2)}</strong>
        : t.startsWith('`') && t.endsWith('`') && t.length > 2 ? <code key={i}>{t.slice(1, -1)}</code>
        : t,
      )}
    </>
  )
}
