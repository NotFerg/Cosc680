import { useEffect, useRef } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import Customizations from './Customizations.jsx'
import { stages, nextStatus, statusLabel } from './orderStatus.js'
import { dashboardTotals, localDay } from './dashboardTotals.js'
import './vendorDashboard.css'

const dollars = new Intl.NumberFormat('en-NZ', { style: 'currency', currency: 'NZD' })
const clock = new Intl.DateTimeFormat('en-NZ', {
  timeZone: 'Pacific/Auckland', hour: 'numeric', minute: '2-digit', hour12: true,
})
const date = new Intl.DateTimeFormat('en-NZ', {
  timeZone: 'Pacific/Auckland', day: 'numeric', month: 'short', year: 'numeric',
})

function money(cents) {
  return Number.isSafeInteger(cents) && cents >= 0 ? dollars.format(cents / 100) : 'Unavailable'
}

function orderNumber(order) {
  return '#' + String(order.id ?? 'Unavailable')
}

function OrderTime({ value }) {
  const day = localDay(value)
  if (!day) return 'Unavailable'
  const instant = new Date(value)
  return <time dateTime={value}>
    {day !== localDay(new Date()) && <small>{date.format(instant)} </small>}
    {clock.format(instant)}
  </time>
}

function Summary({ orders }) {
  const totals = dashboardTotals(orders)
  return <dl className="vd-summary">
    <div><dt>New Orders</dt><dd>{totals.newOrders}</dd></div>
    <div><dt>Total Orders</dt><dd>{totals.totalOrders ?? 'Unavailable'}</dd></div>
    <div><dt>Daily Sales</dt><dd>{totals.dailySales !== null ? money(totals.dailySales)
      : totals.confirmedSales !== undefined ? <>At least {money(totals.confirmedSales)} <small>(incomplete data)</small></>
      : 'Incomplete collection data'}</dd></div>
  </dl>
}

function Queue({ orders, completed, setSearch, dashboard, busy }) {
  const rows = orders.filter(order => (order.status === 'collected') === completed)
  // The staff API returns dashboard rows oldest first, with ID as the tie-breaker.
  if (completed) rows.reverse()
  return <>
    <Summary orders={orders} />
    <div className="vd-switch" role="group" aria-label="Order list">
      <button aria-pressed={!completed} onClick={() => setSearch({}, { replace: true })}>Current orders</button>
      <button aria-pressed={completed} onClick={() => setSearch({ list: 'completed' }, { replace: true })}>Completed orders</button>
    </div>
    {rows.length === 0 && busy ? <p role="status">Loading orders…</p> : rows.length === 0 ? <p>{completed ? 'No completed orders.' : 'No active orders.'}</p> :
      <ul className="vd-list" aria-label="Orders">
        <li className="vd-columns" aria-hidden="true">
          <span>Order #</span><span>Name</span><span>Total</span><span>Order Time</span><span>Status</span>
        </li>
        {rows.map(order => <li key={order.id}>
          <Link className="vd-row" to={dashboard + '/' + encodeURIComponent(order.id) + (completed ? '?list=completed' : '')}>
            <strong className="vd-number">{orderNumber(order)}</strong>
            <span>{order.customerName || '—'}</span>
            <span>{money(order.totalCents)}</span>
            <OrderTime value={order.receivedAt} />
            <span className="vd-badge" data-stage={order.status}>{statusLabel(order.status)}</span>
          </Link>
        </li>)}
      </ul>}
  </>
}

function Details({ order, busy, onUpdate }) {
  const next = nextStatus(order.status)
  return <>
    <div className="vd-stages" role="group" aria-label="Order status">
      {stages.map(({ value, label }) => (
        <button key={value} aria-current={value === order.status ? 'step' : undefined}
          disabled={busy || value !== next} onClick={() => onUpdate(order, value)}>
          {label}
        </button>
      ))}
    </div>
    <div className="vd-info">
      <div>
        {order.customerName && <strong>{order.customerName}</strong>}
        {!order.customerName && !order.customerPhone && !order.customerEmail &&
          <span>No contact details on this order.</span>}
        {order.customerPhone && <div>{order.customerPhone}</div>}
        {order.customerEmail && <div>{order.customerEmail}</div>}
      </div>
      <OrderTime value={order.receivedAt} />
    </div>
    {order.items?.length ? <ul className="vd-items">
      {order.items.map((item, index) => <li key={item.id ?? index}>
        <div><strong>{item.name || 'Item name unavailable'}</strong>
          <Customizations changes={item.customizations} />
        </div>
        <strong>× {item.quantity ?? '?'}</strong>
      </li>)}
    </ul> : <p>Item information unavailable.</p>}
    {order.note && <p><strong>Order note</strong><br />{order.note}</p>}
    <div className="vd-total"><strong>Total</strong>{money(order.totalCents)}</div>
  </>
}

export default function VendorDashboard({ orders, busy, saving, queueError, unconfirmedOrders, onRefresh, onUpdate }) {
  const { vendorId, orderId } = useParams()
  const [search, setSearch] = useSearchParams()
  const completed = search.get('list') === 'completed'
  const dashboard = '/vendors/' + encodeURIComponent(vendorId) + '/dashboard'
  const selected = orderId && orders?.find(order => String(order.id) === orderId)
  const heading = useRef(null)
  useEffect(() => {
    if (orderId) heading.current?.focus()
  }, [orderId])

  return <section className="vendor-dashboard">
    {orderId && <Link className="vd-back" replace to={dashboard + (completed ? '?list=completed' : '')}>← Dashboard</Link>}
    <header>
      <h1 ref={heading} tabIndex={-1}>
        {orderId ? 'Order' : 'Dashboard'}
        {selected && <span className="vd-number">{orderNumber(selected)}</span>}
      </h1>
      <button className="vd-refresh" onClick={onRefresh} disabled={busy} aria-label="Refresh">
        <span aria-hidden="true">↻</span> Refresh
      </button>
    </header>
    {queueError && <p role="alert">{queueError}</p>}
    {unconfirmedOrders.length > 0 && <p role="alert">
      Status update could not be confirmed for {unconfirmedOrders.map(orderNumber).join(', ')}. Refresh to check the saved status.
    </p>}
    {saving && <p role="status">Saving status…</p>}
    {!orders && !queueError && <p role="status">Loading orders…</p>}
    {orders && (orderId
      ? selected ? <Details order={selected} busy={busy || unconfirmedOrders.some(order => order.id === selected.id)} onUpdate={onUpdate} />
        : <p role="alert">This order is unavailable for this vendor.</p>
      : <Queue busy={busy} orders={orders} completed={completed} setSearch={setSearch} dashboard={dashboard} />)}
  </section>
}
