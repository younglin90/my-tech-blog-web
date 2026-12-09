export function VenturiCavitationFlow() {
  return (
    <figure style={{ margin: '1.5rem 0', padding: 12, border: '1px solid var(--border)', borderRadius: 8 }}>
      <svg viewBox="0 0 280 160" role="img" aria-labelledby="vapor-equilibrium-title" style={{ width: '100%', maxWidth: 420, display: 'block', margin: 'auto' }}>
        <title id="vapor-equilibrium-title">Conceptual illustration of liquid and vapor in equilibrium</title>
        <rect x="24" y="16" width="232" height="128" rx="8" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="M25 80 H255 V136 Q255 143 248 143 H32 Q25 143 25 136 Z" fill="#0ea5e9" opacity=".35" />
        <path d="M25 80 H255" stroke="#38bdf8" strokeWidth="2" />
        <g fill="#94a3b8"><circle cx="55" cy="38" r="3" /><circle cx="94" cy="61" r="3" /><circle cx="135" cy="34" r="3" /><circle cx="174" cy="57" r="3" /><circle cx="222" cy="38" r="3" /></g>
      </svg>
      <figcaption style={{ textAlign: 'center', fontSize: 12, color: 'var(--text-muted)' }}>Liquid and vapor: equilibrium sketch, not a flow or erosion simulation.</figcaption>
    </figure>
  )
}
