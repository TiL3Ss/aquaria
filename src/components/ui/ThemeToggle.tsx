'use client'

import { Moon, Sun } from 'lucide-react'

export default function ThemeToggle() {
  function toggle() {
    const root = document.documentElement
    const dark = root.dataset.theme === 'dark' ||
      (!root.dataset.theme && window.matchMedia('(prefers-color-scheme: dark)').matches)
    const theme = dark ? 'light' : 'dark'
    root.dataset.theme = theme
    try { localStorage.setItem('aquaria-theme', theme) } catch {}
  }

  return (
    <button className="aq-theme-toggle" type="button" aria-label="Cambiar tema" title="Cambiar tema" onClick={toggle}>
      <Moon className="aq-moon" size={17} aria-hidden />
      <Sun className="aq-sun" size={17} aria-hidden />
    </button>
  )
}
