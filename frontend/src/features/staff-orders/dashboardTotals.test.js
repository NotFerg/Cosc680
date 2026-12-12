import { expect, it } from 'vitest'
import { dashboardTotals } from './dashboardTotals.js'

const now = new Date('2026-12-11T11:00:00Z')
const yesterday = '2026-12-11T10:59:59Z'
const collected = { id: 1, status: 'collected', receivedAt: yesterday, collectedAt: now, totalCents: 1250, currency: 'NZD' }

it('counts distinct orders by Auckland placement day and sales by collection day', () => {
  const rows = [
    collected, collected,
    { ...collected, id: 2, receivedAt: now, totalCents: 750 },
    { ...collected, id: 3, collectedAt: yesterday },
    { id: 4, status: 'received', receivedAt: yesterday },
    { id: 5, status: 'received', receivedAt: now },
  ]
  expect(dashboardTotals(rows, now)).toEqual({ newOrders: 2, totalOrders: 2, dailySales: 2000 })
  rows[4].status = 'preparing'
  expect(dashboardTotals(rows, now)).toEqual({ newOrders: 1, totalOrders: 2, dailySales: 2000 })
})

it('uses the recorded collection day or a provable same-day collection', () => {
  const unstamped = { ...collected, id: 2, receivedAt: now, collectedAt: null }
  expect(dashboardTotals([unstamped], now).dailySales).toBe(1250)
  expect(dashboardTotals([unstamped, collected, collected], now).dailySales).toBe(2500)
  expect(dashboardTotals([{ ...unstamped, receivedAt: yesterday }], now).dailySales).toBe(0)
  expect(dashboardTotals([{ ...collected, totalCents: null }], now).dailySales).toBeNull()
})
