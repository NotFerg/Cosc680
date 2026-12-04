import { statusLabel } from './orderStatus.js'
import { useEffect, useState } from 'react'

export default function RemoteOrderDetails({ summary, source, revision, busy, onUpdate, children }) {
  const [details, setDetails] = useState(null)
  const [openingRevision] = useState(revision)
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    async function read() {
      setDetails(null)
      setError('')
      try {
        const result = await source.details(summary.id, { retry: attempt > 0 || revision !== openingRevision })
        if (result?.id !== summary.id) throw new Error('Invalid order details')
        if (active) setDetails(result)
      } catch {
        if (active) setError('Could not load order details.')
      }
    }
    read()
    return () => { active = false }
  }, [summary, source, attempt, revision, openingRevision])

  const next = details && source.nextStatus?.(details.status)
  return <>
    {error && <p role="alert">{error}</p>}
    {details ? children(details, next && (
      <button className="staff-orders-next" type="button" disabled={busy} onClick={() => onUpdate(summary, next)}>{statusLabel(next)}</button>
    )) : error ? <button className="staff-orders-action" type="button" disabled={busy} onClick={() => setAttempt(value => value + 1)}>Retry details</button>
      : <p role="status">Loading order details…</p>}
  </>
}
