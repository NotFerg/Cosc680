export default function Customizations({ changes }) {
  if (!Array.isArray(changes)) return null
  const groups = { Add: [], Remove: [], Other: [] }
  for (const change of changes.filter(Boolean)) {
    const name = change.name || 'Customization unavailable'
    const match = /^(Extra|No)\s+(.+)$/i.exec(name)
    const group = match ? (match[1].toLowerCase() === 'extra' ? 'Add' : 'Remove') : 'Other'
    groups[group].push({ name: match?.[2] ?? name, quantity: change.quantity })
  }
  return Object.entries(groups).map(([label, entries]) => entries.length > 0 && (
    <div className="staff-modifiers" key={label}>
      <strong>{label}</strong>
      <div>{entries.map(({ name, quantity }, index) => (
        <span key={index}>{name} × {quantity ?? '?'}</span>
      ))}</div>
    </div>
  ))
}
