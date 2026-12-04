import { statusLabel } from './orderStatus.js'
import { useRef, useState } from 'react'
import RemoteOrderDetails from './RemoteOrderDetails.jsx'
import './staffOrders.css'

const receivedTime = new Intl.DateTimeFormat('en-NZ', {
  timeZone: 'Pacific/Auckland', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
})

function timestamp(order) {
  const value = Date.parse(order.receivedAt)
  return Number.isFinite(value) ? value : Infinity
}

function orderLabel(order) {
  if (/^order-\d{3}$/.test(order.reference)) return order.reference
  return order.reference === 0 || order.reference ? `Order ${order.reference}` : 'Reference unavailable'
}

function price(cents, currency) {
  if (!Number.isSafeInteger(cents) || !/^[A-Z]{3}$/.test(currency ?? '')) return 'Price unavailable'
  return new Intl.NumberFormat('en-NZ', { style: 'currency', currency, currencyDisplay: 'code' }).format(cents / 100)
}

function Customizations({ changes }) {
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

function Status({ status }) {
  return <span className="staff-status" data-status={status}>{statusLabel(status)}</span>
}

function OrderDetails({ order, action }) {
  const items = Array.isArray(order.items) ? order.items.filter(Boolean) : []
  return (
    <>
      <div className="staff-orders-details-title">
        <h3>{orderLabel(order)}</h3>
        <Status status={order.status} />
        {action}
      </div>
      {items.length ? (
        <ul className="staff-orders-items">
          {items.map((item, index) => (
            <li key={item.id ?? index}>
              <strong>{item.name || 'Item name unavailable'}</strong>
              <span>Quantity: {String(item.quantity ?? '').trim() || 'Unavailable'}</span>
              <Customizations changes={item.customizations} />
            </li>
          ))}
        </ul>
      ) : <p>Item information unavailable.</p>}
      {order.note && <p><strong>Order note</strong><br />{order.note}</p>}
      <div className="staff-orders-total"><strong>Total</strong><strong>{price(order.totalCents, order.currency)}</strong></div>
    </>
  )
}

// The caller supplies orders for one truck. The preview uses synthetic data.
export default function StaffOrders({ orders = [], preview = false, list, onListChange, source, onUpdate, busy, saving, queueError, unconfirmedOrders = [], awaitingOrders, onRefresh, revision = 0, children }) {
  const [selectedId, setSelectedId] = useState(null)
  const [localList, setLocalList] = useState('active')
  const completed = (list ?? localList) === 'completed'
  const selectedCard = useRef(null)
  const detailsHeading = useRef(null)
  const scrollArea = useRef(null)
  function changeView(next) {
    if (next === completed) return
    const changeList = onListChange ?? setLocalList
    changeList(next ? 'completed' : 'active')
    setSelectedId(null)
  }
  function returnToOrder() {
    selectedCard.current?.focus({ preventScroll: true })
    selectedCard.current?.closest('li')?.scrollIntoView?.({ block: 'start' })
  }
  const sorted = (Array.isArray(orders) ? orders : []).filter(order => order && (order.status === 'collected') === completed)
    .sort((a, b) => completed ? timestamp(b) - timestamp(a) : timestamp(a) - timestamp(b))
  const selected = selectedId == null ? null : sorted.find(order => order.id === selectedId)
  const next = selected && !source?.details && source?.nextStatus?.(selected.status)
  return (
    <main className="staff-orders">
      <header className="staff-orders-topbar">
        <h1>Incoming pickup orders</h1>
        {unconfirmedOrders.length > 0 && <p role="alert">
          Status update could not be confirmed for {unconfirmedOrders.map(orderLabel).join(', ')}. Refresh to check the latest saved status.
        </p>}
      </header>
      <div className="staff-orders-scroll" ref={scrollArea}>
        {children}
        <div className="staff-orders-content">
          <p>{preview && 'Preview with sample orders · '}New Zealand time</p>
          <div className="staff-orders-layout">
            <section aria-labelledby="queue-heading">
              <div className="staff-orders-heading">
                <h2 id="queue-heading">Order queue</h2>
              </div>
              <div className="staff-orders-views" role="group" aria-label="Order list">
                <button type="button" disabled={saving} aria-pressed={!completed} onClick={() => changeView(false)}>Current orders</button>
                <button type="button" disabled={saving} aria-pressed={completed} onClick={() => changeView(true)}>Completed orders</button>
              </div>
              {queueError && <p role="alert">{queueError}</p>}
              {sorted.length ? (
                <ul className="staff-orders-queue">
                  {sorted.map((order, index) => (
                    <li className={selected === order ? 'is-selected' : undefined} key={order.id ?? `missing-${index}`}>
                      <button className="staff-orders-select" ref={selected === order ? selectedCard : null} type="button" disabled={order.id == null} aria-pressed={selected?.id === order.id && order.id != null} onClick={() => setSelectedId(order.id)}>
                        <strong>{orderLabel(order)}</strong>
                        <Status status={order.status} />
                        {Number.isFinite(timestamp(order))
                          ? <time dateTime={order.receivedAt}>{receivedTime.format(timestamp(order))}</time>
                          : <small>Received time unavailable</small>}
                      </button>
                      {selected === order && (
                        <button className="staff-orders-jump" type="button" onClick={() => {
                          detailsHeading.current?.focus({ preventScroll: true })
                          detailsHeading.current?.scrollIntoView?.({ block: 'start' })
                        }}>View details</button>
                      )}
                    </li>
                  ))}
                </ul>
              ) : awaitingOrders ? (!queueError && <p role="status">Loading orders…</p>) : <p>{completed ? 'No completed orders.' : 'No active orders.'}</p>}
            </section>
            <section aria-labelledby="details-heading" aria-live="polite">
              <div className="staff-orders-heading">
                <h2 ref={detailsHeading} id="details-heading" tabIndex={-1}>Order details</h2>
                {selected && <button type="button" className="staff-orders-jump" onClick={returnToOrder}>Back to order</button>}
              </div>
              {selected && source?.details ? <RemoteOrderDetails key={selected.id} summary={selected} source={source} revision={revision}
                busy={busy} onUpdate={onUpdate}>
                {(details, action) => <OrderDetails order={details} action={action} />}
              </RemoteOrderDetails> : selected ? <OrderDetails order={selected} action={next &&
                <button className="staff-orders-next" type="button" disabled={busy} onClick={() => onUpdate(selected, next)}>{statusLabel(next)}</button>
              } /> : <p>{selectedId == null ? 'Select an order to view its details.' : 'The selected order is no longer available.'}</p>}
            </section>
          </div>
        </div>
      </div>
      <div className="staff-orders-bottom-bar">
        <button type="button" className="staff-orders-action" aria-label="Back to top" title="Back to top"
          onClick={() => scrollArea.current?.scrollTo({ top: 0, behavior: 'instant' })}>TOP</button>
        {onRefresh && <button className="staff-orders-action staff-orders-refresh" type="button" aria-label="Refresh" title="Refresh orders" disabled={busy} onClick={onRefresh}>&#x21bb;</button>}
      </div>
    </main>
  )
}
