'use client'

import { useId, useState, type ReactNode } from 'react'
import { List } from 'lucide-react'

export type SectionLink = { id: string; label: string }

export default function SectionShortcuts({ sections, summary }: { sections: SectionLink[]; summary?: ReactNode }) {
  const id = useId()
  const [open, setOpen] = useState(false)

  function jump(target: string) {
    setOpen(false)
    const section = document.getElementById(target)
    if (!section) return
    section.focus({ preventScroll: true })
    section.scrollIntoView({
      block: 'start',
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  }

  return (
    <aside className="aq-shortcuts" onKeyDown={event => { if (event.key === 'Escape') setOpen(false) }}>
      <button className="aq-shortcut-toggle" type="button" aria-controls={id} aria-expanded={open} onClick={() => setOpen(!open)}>
        <List size={17} aria-hidden /> Ir a sección
      </button>
      <nav id={id} className="aq-shortcut-list" data-open={open} aria-label="Secciones">
        <span>Ir a sección</span>
        {sections.map(section => (
          <button key={section.id} type="button" onClick={() => jump(section.id)}>{section.label}</button>
        ))}
      </nav>
      {summary && <div className="aq-section-summary">{summary}</div>}
    </aside>
  )
}
