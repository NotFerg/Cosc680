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

it('distinguishes empty sales from unknown collection times and prices', () => {
  expect(dashboardTotals([], now).dailySales).toBe(0)
  expect(dashboardTotals([{ ...collected, totalCents: null }], now).dailySales).toBeNull()
  const legacy = { ...collected, collectedAt: null }
  expect(dashboardTotals([legacy], now).dailySales).toBeNull()
  expect(dashboardTotals([{ ...legacy, collectionTrackingSince: now }], now).dailySales).toBeNull()
  expect(dashboardTotals([{ ...legacy, collectionTrackingSince: yesterday }], now).dailySales).toBe(0)
})

it('counts same-day collections and flags older orders with unknown collection times', () => {
  const fresh = { ...collected, receivedAt: now, collectedAt: null }
  expect(dashboardTotals([fresh], now).dailySales).toBe(1250)
  const legacy = { ...collected, id: 2, collectedAt: null }
  expect(dashboardTotals([legacy, fresh, fresh], now)).toMatchObject({
    dailySales: null, confirmedSales: 1250,
  })
})
