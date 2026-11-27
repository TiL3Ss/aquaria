import { LoaderCircle } from 'lucide-react'

export default function Loading() {
  return (
    <div className="aq-page-loader" role="status" aria-live="polite">
      <span className="aq-page-loader-icon"><LoaderCircle size={25} aria-hidden /></span>
      <span>Cargando Aquaria…</span>
    </div>
  )
}
