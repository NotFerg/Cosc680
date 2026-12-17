const calendar = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Pacific/Auckland', year: 'numeric', month: '2-digit', day: '2-digit',
})

export function localDay(value) {
  const date = new Date(value)
  return value && Number.isFinite(date.getTime()) ? calendar.format(date) : null
}

export function summarizeDay(orders, day = localDay(new Date())) {
  let newOrders = 0
  const rows = []
  let sales = 0
  let knownDates = true
  let knownSales = true
  const seen = new Set()
  for (const order of orders) {
    if (seen.has(order.id)) continue
    seen.add(order.id)
    const placed = localDay(order.receivedAt)
    if (!placed) knownDates = false
    if (placed !== day) continue
    rows.push(order)
    if (order.status === 'received') newOrders++
    // Collection confirms the sale. Its value belongs to the original order day.
    if (order.status !== 'collected') continue
    if (order.currency !== 'NZD' || !Number.isSafeInteger(order.totalCents) || order.totalCents < 0) {
      knownSales = false
    } else {
      sales += order.totalCents
    }
  }
  return {
    rows,
    totals: {
      newOrders,
      totalOrders: knownDates ? rows.length : null,
      dailySales: knownSales && Number.isSafeInteger(sales) ? sales : null,
    },
  }
}
