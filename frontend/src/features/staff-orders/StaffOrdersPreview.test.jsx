// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import StaffOrdersPreview from './StaffOrdersPreview.jsx'

import StaffOrders from './StaffOrders.jsx'

afterEach(cleanup)

const later = {
  id: 'later', reference: 'B', status: 'Pending', receivedAt: '2026-12-01T11:00:00+13:00',
  items: [], currency: 'NZD',
}
const earlier = {
  id: 'earlier', reference: 'A', status: 'Preparing', receivedAt: '2026-12-01T10:00:00+13:00',
  items: [{ id: 'soup', name: 'Soup', quantity: 2 }], totalCents: 0, currency: 'NZD',
}

describe('staff order preview', () => {
  it('orders the queue chronologically and replaces all details when the selection changes', () => {
    const orders = Object.freeze([later, earlier])
    render(<StaffOrdersPreview orders={orders} />)
    const [first, second] = screen.getAllByRole('button', { name: /Order [AB]/ })
    expect(first.textContent).toContain('Order A')
    expect(second.textContent).toContain('Order B')
    const details = within(screen.getByRole('region', { name: 'Order details' }))
    fireEvent.click(first)
    expect(details.getByRole('heading', { name: 'Order A' })).toBeTruthy()
    expect(details.getByText('Soup')).toBeTruthy()
    expect(details.getByText('Quantity: 2')).toBeTruthy()
    expect(details.getByText(/NZD\s*0\.00/)).toBeTruthy()
    fireEvent.click(second)
    expect(details.getByRole('heading', { name: 'Order B' })).toBeTruthy()
    expect(details.queryByText('Soup')).toBeNull()
    expect(details.getByText('Price unavailable')).toBeTruthy()
    expect(details.getByText('Item information unavailable.')).toBeTruthy()
  })

  it('clears stale details when the selected order disappears', () => {
    const { rerender } = render(<StaffOrdersPreview orders={[earlier]} />)
    fireEvent.click(screen.getByRole('button', { name: /Order A/ }))
    rerender(<StaffOrdersPreview orders={[]} />)
    expect(screen.getByText('No active orders.')).toBeTruthy()
    expect(screen.queryByText('Soup')).toBeNull()
    expect(screen.getByText(/no longer available/i)).toBeTruthy()
  })
})

it('renders the staff view without substituting sample orders when no data is supplied', () => {
  render(<StaffOrders />)
  expect(screen.getByText('No active orders.')).toBeTruthy()
  expect(screen.queryByRole('button', { name: /Order [0-9]+/ })).toBeNull()
  expect(screen.queryByText(/sample orders/i)).toBeNull()
})

it('shows completed orders separately and clears details when switching queues', () => {
  render(<StaffOrdersPreview />)
  fireEvent.click(screen.getByRole('button', { name: /Order 109/ }))
  expect(screen.queryByRole('button', { name: /Order 100/ })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /completed orders/i }))
  expect(screen.queryByRole('heading', { name: 'Order 109' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /Order 100/ }))
  expect(screen.getByRole('heading', { name: 'Order 100' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /current orders/i }))
  expect(screen.queryByRole('heading', { name: 'Order 100' })).toBeNull()
})
