import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import Customizations from './Customizations.jsx'
import { stages, nextStatus, statusLabel } from './orderStatus.js'
import { summarizeDay, localDay } from './dashboardTotals.js'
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

function OrderTime({ value, showDate = localDay(value) !== localDay(new Date()) }) {
  const instant = new Date(value)
  if (!value || !Number.isFinite(instant.getTime())) return 'Unavailable'
  return <time dateTime={value}>
    {showDate && <small>{date.format(instant)} </small>}
    {clock.format(instant)}
  </time>
}

function Summary({ totals }) {
  return <dl className="vd-summary">
    <div><dt>New Orders</dt><dd>{totals.newOrders}</dd></div>
    <div><dt>Total Orders</dt><dd>{totals.totalOrders ?? 'Unavailable'}</dd></div>
    <div><dt>Daily Sales</dt><dd title="Total for collected orders placed on the selected date, in Christchurch local time">{totals.dailySales === null ? '—' : money(totals.dailySales)}</dd></div>
  </dl>
}

const OrderRow = memo(function OrderRow({ order, dashboard, search, showDate }) {
  return <li>
    <Link className="vd-row" to={{ pathname: dashboard + '/' + encodeURIComponent(order.id), search }}>
      <strong className="vd-number">{orderNumber(order)}</strong>
      <span>{order.customerName || '—'}</span>
      <span>{money(order.totalCents)}</span>
      <OrderTime value={order.receivedAt} showDate={showDate} />
      <span className="vd-badge" data-stage={order.status}>{statusLabel(order.status)}</span>
    </Link>
  </li>
})

function Queue({ orders, dashboard, busy, filters, setFilters }) {
  const [search, setSearch] = useSearchParams()
  const today = localDay(new Date())
  const day = search.get('date') || today
  const { query, status } = filters
  const linkSearch = search.toString()
  const { rows: dailyOrders, totals } = useMemo(() => summarizeDay(orders, day), [orders, day])

  const term = query.trim().toLowerCase().replace(/^#\s*/, '')
  const words = term.split(/[\s,]+/).filter(Boolean)
  const rows = !term && !status ? dailyOrders : dailyOrders.filter(order => {
    if (status && order.status !== status) return false
    if (!term || String(order.id).toLowerCase().includes(term)) return true
    const name = order.customerName?.toLowerCase()
    return name && words.length > 0 && words.every(word => name.includes(word))
  })
  return <>
    <Summary totals={totals} />
    <div className="vd-filters" role="search" aria-label="Filter orders">
      <label className="vd-search">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" />
        </svg>
        <input type="search" aria-label="Search orders" placeholder="Search" value={query}
          onChange={event => setFilters({ ...filters, query: event.target.value })} />
      </label>
      <label className="vd-filter">
        <select aria-label="Status" value={status} onChange={event => setFilters({ ...filters, status: event.target.value })}>
          <option value="">Status</option>
          {stages.map(stage => <option key={stage.value} value={stage.value}>{stage.label}</option>)}
        </select>
      </label>
      <label className="vd-filter">
        <input type="date" aria-label="Order date" max={today} value={day}
          onClick={event => event.currentTarget.showPicker?.()}
          onChange={event => {
            const date = event.target.value
            setSearch(date && date < today ? { date } : {}, { replace: true })
          }} />
      </label>
    </div>
    {rows.length === 0 && busy ? <p role="status">Loading orders…</p> : rows.length === 0 ? <p role="status">No matching orders for this date.</p> :
      <ul className="vd-list" aria-label="Orders">
        <li className="vd-columns" aria-hidden="true">
          <span>Order #</span><span>Name</span><span>Total</span><span>Order Time</span><span>Status</span>
        </li>
        {rows.map(order => <OrderRow key={order.id} order={order} dashboard={dashboard}
          search={linkSearch} showDate={day !== today} />)}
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
  const [search] = useSearchParams()
  const [filters, setFilters] = useState(() => ({
    query: '',
    status: search.get('list') === 'completed' ? 'collected' : '',
  }))
  const dashboard = '/vendors/' + encodeURIComponent(vendorId) + '/dashboard'
  const selected = orderId && orders?.find(order => String(order.id) === orderId)
  const heading = useRef(null)
  useEffect(() => {
    if (orderId) heading.current?.focus()
  }, [orderId])

  return <section className="vendor-dashboard">
    {orderId && <Link className="vd-back" replace to={{ pathname: dashboard, search: search.toString() }}>← Dashboard</Link>}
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
      : <Queue busy={busy} orders={orders} dashboard={dashboard} filters={filters} setFilters={setFilters} />)}
  </section>
}
