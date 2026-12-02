import { useEffect, useState } from 'react'
import StaffOrders from './StaffOrders.jsx'

// Mount one workspace per truck. The caller provides its scoped data source.
export default function StaffOrderWorkspace({ source, initialOrders, preview = false, children }) {
  const [orders, setOrders] = useState(initialOrders)
  const [revision, setRevision] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [unconfirmedOrders, setUnconfirmedOrders] = useState([])
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (attempt === 0 && initialOrders !== undefined) return
    let active = true
    async function load() {
      setBusy(true)
      setError('')
      try {
        const latest = await source.list()
        if (!Array.isArray(latest)) throw new Error('Invalid order list')
        if (active) {
          setOrders(latest)
          setUnconfirmedOrders([])
        }
      } catch {
        if (active) setError('Could not load the latest orders. Refresh to try again.')
      } finally {
        if (active) {
          if (attempt > 0) setRevision(value => value + 1)
          setBusy(false)
        }
      }
    }
    load()
    return () => { active = false }
  }, [attempt, initialOrders, source])

  async function updateStatus(order, next) {
    setBusy(true)
    try {
      const saved = await source.updateStatus(order.id, next)
      if (saved?.id !== order.id || saved.status !== next) throw new Error('Update unconfirmed')
      setOrders(previous => previous.map(entry => entry.id === order.id ? saved : entry))
      setUnconfirmedOrders(previous => previous.filter(entry => entry.id !== order.id))
    } catch {
      setUnconfirmedOrders(previous => previous.some(entry => entry.id === order.id) ? previous : [...previous, order])
    } finally {
      setBusy(false)
    }
  }

  return <StaffOrders orders={orders} preview={preview} source={source} revision={revision}
    onUpdate={updateStatus} busy={busy} queueError={error} unconfirmedOrders={unconfirmedOrders}
    awaitingOrders={orders === undefined} onRefresh={() => setAttempt(value => value + 1)}>{children}</StaffOrders>
}
