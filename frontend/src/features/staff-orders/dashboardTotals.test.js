import { expect, it } from 'vitest'
import { summarizeDay } from './dashboardTotals.js'

const now = new Date('2026-12-11T11:00:00Z')
const yesterday = '2026-12-11T10:59:59Z'
const collected = { id: 1, status: 'collected', receivedAt: yesterday, collectedAt: now, totalCents: 1250, currency: 'NZD' }

it('counts distinct orders by Auckland placement day and attributes sales to that same day', () => {
  const rows = [
    collected, collected,
    { ...collected, id: 2, receivedAt: now, totalCents: 750 },
    { ...collected, id: 3, collectedAt: yesterday },
    { id: 4, status: 'received', receivedAt: yesterday },
    { id: 5, status: 'received', receivedAt: now },
  ]
  expect(summarizeDay(rows, '2026-12-12').totals).toEqual({ newOrders: 1, totalOrders: 2, dailySales: 750 })
  rows[5].status = 'preparing'
  expect(summarizeDay(rows, '2026-12-12').totals).toEqual({ newOrders: 0, totalOrders: 2, dailySales: 750 })
})

it('credits late pickup only to the original order day, once collected', () => {
  const order = { ...collected, status: 'ready_for_pickup', collectedAt: null }
  expect(summarizeDay([order], '2026-12-11').totals.dailySales).toBe(0)
  const originalDay = summarizeDay([collected, collected], '2026-12-11')
  expect(originalDay.rows).toEqual([collected])
  expect(originalDay.totals.dailySales).toBe(1250)
  expect(summarizeDay([collected], '2026-12-12').totals.dailySales).toBe(0)
})

it('counts collected orders without a pickup timestamp and flags invalid prices', () => {
  const order = { ...collected, collectedAt: null }
  expect(summarizeDay([order], '2026-12-11').totals.dailySales).toBe(1250)
  expect(summarizeDay([{ ...order, totalCents: null }], '2026-12-11').totals.dailySales).toBeNull()
})
