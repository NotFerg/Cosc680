const calendar = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Pacific/Auckland', year: 'numeric', month: '2-digit', day: '2-digit',
})

export function localDay(value) {
  const date = new Date(value)
  return value && Number.isFinite(date.getTime()) ? calendar.format(date) : null
}

export function dashboardTotals(orders, now = new Date()) {
  const today = localDay(now)
  let newOrders = 0
  let totalOrders = 0
  let sales = 0
  let knownDates = true
  let knownSales = true
  const seen = new Set()
  for (const order of orders) {
    if (seen.has(order.id)) continue
    seen.add(order.id)
    if (order.status === 'received') newOrders++
    const placed = localDay(order.receivedAt)
    if (!placed) knownDates = false
    if (placed === today) totalOrders++
    if (order.status !== 'collected') continue

    const collected = localDay(order.collectedAt)
    if (!collected) {
      // Legacy collections predate tracking, but their precise day is unknown.
      const bound = localDay(order.collectionTrackingSince)
      if (!bound || bound >= today) knownSales = false
    } else if (collected === today) {
      if (order.currency !== 'NZD' || !Number.isSafeInteger(order.totalCents) || order.totalCents < 0) {
        knownSales = false
      } else {
        sales += order.totalCents
      }
    }
  }
  return {
    newOrders,
    totalOrders: knownDates ? totalOrders : null,
    dailySales: knownSales && Number.isSafeInteger(sales) ? sales : null,
  }
}
