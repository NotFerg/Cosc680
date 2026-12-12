// @vitest-environment jsdom
import { StrictMode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import StaffOrdersPreview from './StaffOrdersPreview.jsx'

import StaffOrderWorkspace from './StaffOrderWorkspace.jsx'
import StaffOrders from './StaffOrders.jsx'

afterEach(cleanup)

const later = {
  id: 'later', reference: 'B', status: 'received', receivedAt: '2026-12-01T11:00:00+13:00',
  items: [], currency: 'NZD',
}
const earlier = {
  id: 'earlier', reference: 'A', status: 'preparing', receivedAt: '2026-12-01T10:00:00+13:00',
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

it('shows completed orders separately and clears details when switching queues', async () => {
  render(<StaffOrdersPreview />)
  fireEvent.click(screen.getByRole('button', { name: /Order 109/ }))
  expect(screen.queryByRole('button', { name: /Order 100/ })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /completed orders/i }))
  expect(screen.queryByRole('heading', { name: 'Order 109' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /Order 100/ }))
  expect(await screen.findByRole('heading', { name: 'Order 100' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /current orders/i }))
  expect(screen.queryByRole('heading', { name: 'Order 100' })).toBeNull()
})

it('reads the saved queue, removes collected orders and keeps the remaining orders sorted', async () => {
  const collected = { ...earlier, status: 'collected' }
  const incoming = { ...later, id: 'new', reference: 'C', receivedAt: '2026-12-01T11:05:00+13:00' }
  const source = { list: vi.fn().mockResolvedValue([incoming, collected, later]), updateStatus: vi.fn() }
  render(<StaffOrderWorkspace view={StaffOrders} source={source} initialOrders={[earlier, later]} />)
  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
  await screen.findByRole('button', { name: /Order C/ })
  expect(screen.getAllByRole('button', { name: /Order [ABC]/ }).map(el => el.querySelector('strong').textContent))
    .toEqual(['Order B', 'Order C'])
  fireEvent.click(screen.getByRole('button', { name: 'Completed orders' }))
  expect(screen.getByRole('button', { name: /Order A/ })).toBeTruthy()
  expect(source.list).toHaveBeenCalledTimes(1)
  expect(source.updateStatus).not.toHaveBeenCalled()
})

it('recovers from a failed initial read and retains the queue on a failed refresh', async () => {
  const source = { list: vi.fn().mockRejectedValueOnce(Error()).mockResolvedValueOnce([later]).mockRejectedValueOnce(Error()) }
  render(<StaffOrderWorkspace view={StaffOrders} source={source} />)
  await screen.findByRole('alert')
  expect(screen.queryByText('No active orders.')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
  await screen.findByRole('button', { name: /Order B/ })
  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
  await screen.findByRole('alert')
  expect(screen.getByRole('button', { name: /Order B/ })).toBeTruthy()
})

it('retries detail retrieval and keeps the last confirmed status after a rejected update', async () => {
  const source = {
    details: vi.fn().mockRejectedValueOnce(Error()).mockResolvedValue(later),
    nextStatus: () => 'preparing',
    updateStatus: vi.fn().mockRejectedValue(Error()),
  }
  render(<StaffOrderWorkspace view={StaffOrders} source={source} initialOrders={[later]} />)
  fireEvent.click(screen.getByRole('button', { name: /Order B/ }))
  await screen.findByText('Could not load order details.')
  fireEvent.click(screen.getByRole('button', { name: 'Retry details' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Preparing' }))
  await screen.findByText(/update could not be confirmed/i)
  expect(within(screen.getByRole('region', { name: 'Order details' })).getByText('Received')).toBeTruthy()
})

it('shows a failed update for its original order after switching orders, until refresh succeeds', async () => {
  const orders = [earlier, later]
  let rejectUpdate
  const source = {
    list: vi.fn().mockRejectedValueOnce(Error()).mockResolvedValue(orders),
    details: async id => orders.find(order => order.id === id),
    nextStatus: () => 'ready_for_pickup',
    updateStatus: () => new Promise((_, reject) => { rejectUpdate = reject }),
  }
  render(<StaffOrderWorkspace view={StaffOrders} source={source} initialOrders={orders} />)
  fireEvent.click(screen.getByRole('button', { name: /Order A/ }))
  fireEvent.click(await screen.findByRole('button', { name: 'Ready for Pickup' }))
  fireEvent.click(screen.getByRole('button', { name: /Order B/ }))
  await screen.findByRole('heading', { name: 'Order B' })
  rejectUpdate(Error())
  const warning = await screen.findByRole('alert')
  expect(warning.textContent).toContain('Order A')
  expect(screen.getByRole('heading', { name: 'Order B' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
  await screen.findByText(/could not load the latest orders/i)
  expect(warning.isConnected).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
  await within(screen.getByRole('region', { name: 'Order details' })).findByRole('heading', { name: 'Order B' })
  await vi.waitFor(() => expect(screen.queryAllByRole('alert')).toHaveLength(0))
})

it('labels missing or blank quantities and preserves zero and supplied quantities', () => {
  const quantities = ['', '  ', null, undefined, 0, 2]
  const items = quantities.map((quantity, id) => ({ id, name: 'Soup', quantity }))
  render(<StaffOrders orders={[{ ...earlier, items }]} />)
  fireEvent.click(screen.getByRole('button', { name: /Order A/ }))
  expect(screen.getAllByText('Quantity: Unavailable')).toHaveLength(4)
  expect(screen.getByText('Quantity: 0')).toBeTruthy()
  expect(screen.getByText('Quantity: 2')).toBeTruthy()
})

it.each([true, false])('retries only the selected detail once when queue refresh succeeds: %s', async queueSucceeds => {
  const list = vi.fn()
  if (queueSucceeds) list.mockResolvedValue([{ ...earlier }, { ...later }])
  else list.mockRejectedValue(Error())
  const details = vi.fn().mockRejectedValueOnce(Error()).mockResolvedValue(earlier)
  render(<StaffOrderWorkspace view={StaffOrders} source={{ list, details }} initialOrders={[earlier, later]} />)
  fireEvent.click(screen.getByRole('button', { name: /Order A/ }))
  await screen.findByText('Could not load order details.')
  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
  await screen.findByText('Soup')
  expect(list).toHaveBeenCalledTimes(1)
  expect(details.mock.calls).toEqual([
    [earlier.id, { retry: false }],
    [earlier.id, { retry: true }],
  ])
  if (!queueSucceeds) expect(screen.getByRole('alert').textContent).toMatch(/latest orders/)
})

it('shows the preview changes after refresh and does not duplicate orders on another refresh', async () => {
  render(<StaffOrdersPreview />)
  fireEvent.click(screen.getByRole('button', { name: /Order 102/ }))
  await screen.findByRole('heading', { name: 'Order 102' })
  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
  await screen.findByRole('button', { name: /Order 110/ })
  expect(screen.queryByRole('heading', { name: 'Order 102' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
  fireEvent.click(screen.getByRole('button', { name: 'Completed orders' }))
  fireEvent.click(screen.getByRole('button', { name: /Order 102/ }))
  await screen.findByRole('heading', { name: 'Order 102' })
  fireEvent.click(screen.getByRole('button', { name: 'Current orders' }))
  expect(screen.getAllByRole('button', { name: /Order 110/ })).toHaveLength(1)
})

it('lets staff replay preview failures and recover using the regular controls', async () => {
  render(<StrictMode><StaffOrdersPreview /></StrictMode>)
  const choose = value => fireEvent.change(screen.getByLabelText('Preview scenario'), { target: { value } })
  const click = name => fireEvent.click(screen.getByRole('button', { name }))
  choose('refresh')
  click('Refresh')
  await screen.findByText(/could not load the latest orders/i)
  click('Refresh')
  await screen.findByRole('button', { name: /Order 110/ })
  choose('details')
  click(/Order 103/)
  await screen.findByText('Could not load order details.')
  expect(screen.queryByText('Please label the customized burger.')).toBeNull()
  await act(async () => { click('Retry details') })
  await screen.findByRole('heading', { name: 'Order 103' })
  expect(screen.getByText('Please label the customized burger.')).toBeTruthy()
  click(/Order 101/)
  await screen.findByRole('heading', { name: 'Order 101' })
  click(/Order 103/)
  await screen.findByText('Could not load order details.')
  click('Refresh')
  await screen.findByRole('button', { name: /Order 110/ })
  await screen.findByText('Please label the customized burger.')
  choose('update')
  click(/Order 101/)
  fireEvent.click(await screen.findByRole('button', { name: 'Preparing' }))
  await screen.findByText(/update could not be confirmed/i)
  click('Refresh')
  await screen.findByRole('button', { name: /Order 110/ })
  expect(await within(screen.getByRole('region', { name: 'Order details' })).findByText('Received')).toBeTruthy()
  choose('conflict')
  click(/Order 102/)
  fireEvent.click(await screen.findByRole('button', { name: 'Ready for Pickup' }))
  await screen.findByText(/update could not be confirmed/i)
  click('Refresh')
  await screen.findByRole('button', { name: /Order 110/ })
  click('Completed orders')
  expect(screen.getByRole('button', { name: /Order 102/ })).toBeTruthy()
})

it('keeps Order 101 active through pickup readiness and archives it only after collection', async () => {
  render(<StaffOrdersPreview />)
  const order = () => screen.getByRole('button', { name: /Order 101/ })
  const details = () => within(screen.getByRole('region', { name: 'Order details' }))
  fireEvent.click(order())
  for (const [current, next] of [
    ['Received', 'Preparing'],
    ['Preparing', 'Ready for Pickup'],
    ['Ready for Pickup', 'Collected'],
  ]) {
    await within(order()).findByText(current)
    await details().findByText(current)
    fireEvent.click(await details().findByRole('button', { name: next }))
  }
  await vi.waitFor(() => expect(screen.queryByRole('button', { name: /Order 101/ })).toBeNull())
  fireEvent.click(screen.getByRole('button', { name: 'Completed orders' }))
  fireEvent.click(order())
  await details().findByText('Collected')
  expect(details().queryByRole('button', { name: /^(Preparing|Ready for Pickup|Collected)$/ })).toBeNull()
})
