export function DeanSecondaryFlow() {
  return (
    <figure style={{ margin: '1.5rem 0', padding: 12, border: '1px solid var(--border)', borderRadius: 8 }}>
      <svg role="img" aria-labelledby="dean-schematic-title" viewBox="0 0 320 240" style={{ width: '100%', maxWidth: 420, display: 'block', margin: 'auto' }}>
        <title id="dean-schematic-title">Conceptual cross-section with two counter-rotating circulation arrows</title>
        <circle cx="160" cy="120" r="96" fill="none" stroke="currentColor" strokeWidth="2" />
        <g fill="none" stroke="#0ea5e9" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M 160 110 C 218 110 218 42 160 42 C 103 42 103 110 150 110" />
          <path d="M 140 101 L 150 110 L 140 119" />
          <path d="M 160 130 C 218 130 218 198 160 198 C 103 198 103 130 150 130" />
          <path d="M 140 121 L 150 130 L 140 139" />
        </g>
      </svg>
      <figcaption style={{ textAlign: 'center', fontSize: 12, color: 'var(--text-muted)' }}>Conceptual illustration only. Not a computed velocity field.</figcaption>
    </figure>
  )
}
