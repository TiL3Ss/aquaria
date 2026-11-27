const widths = ['72%', '46%', '83%', '61%']

export default function ContentSkeleton({ label, cards = 2 }: { label: string; cards?: number }) {
  return (
    <div className="aq-skeleton-cards" role="status">
      <span className="sr-only">{label}</span>
      {Array.from({ length: cards }, (_, index) => (
        <div className="aq-panel aq-skeleton-card" key={index} aria-hidden>
          <div className="aq-skeleton aq-skeleton-title" />
          {widths.map(width => <div className="aq-skeleton aq-skeleton-line" style={{ width }} key={width} />)}
        </div>
      ))}
    </div>
  )
}
