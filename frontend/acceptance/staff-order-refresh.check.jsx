import { once } from 'node:events'
import { createServer } from 'node:http'
import { MemoryRouter } from 'react-router'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import App from '../src/App.jsx'
import { AuthProvider } from '../src/auth/AuthProvider.jsx'
import { createStaffOrderFixture } from '../../backend/test-support/staff-order-fixture.js'

vi.mock('../src/lib/supabase.js', () => ({ supabase: null }))

const servers = []
async function listen(handler) {
  const server = createServer(handler)
  servers.push(server)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return 'http://127.0.0.1:' + server.address().port
}

let fixture
let requests

beforeEach(() => {
  fixture = createStaffOrderFixture()
  fixture.orders.find(row => row.id === 'new').created_at = new Date().toISOString()
  requests = []
})

afterEach(cleanup)
afterAll(async () => {
  await Promise.all(servers.splice(0).map(server =>
    new Promise(resolve => server.close(resolve))))
  vi.unstubAllEnvs()
})

beforeAll(async () => {
  vi.stubEnv('SUPABASE_URL', await listen((req, res) => fixture.handleSupabase(req, res)))
  vi.stubEnv('SUPABASE_PUBLISHABLE_KEY', 'local-test-key')
  const { default: app } = await import('../../backend/src/app.js')
  const apiOrigin = await listen((req, res) => {
    const path = req.url
    res.once('finish', () => requests.push([req.method, path, req.headers.authorization, res.statusCode]))
    app(req, res)
  })
  vi.stubEnv('VITE_API_BASE_URL', apiOrigin)
})

function openVendorQueue() {
  const session = {
    access_token: 'employee', expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: { id: '00000000-0000-4000-8000-000000000001' },
  }
  const client = { auth: {
    getSession: async () => ({ data: { session }, error: null }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
  } }
  render(<MemoryRouter initialEntries={['/vendors/1/orders']}>
    <AuthProvider client={client}><App /></AuthProvider>
  </MemoryRouter>)
}

async function expectStep(label) {
  await waitFor(() => expect(screen.getByRole('button', { name: label }).getAttribute('aria-current')).toBe('step'))
}

it('refreshes the selected order through the staff API and keeps it visible after collection', async () => {
  openVendorQueue()
  const card = await screen.findByRole('link', { name: /#new.*Received/ })
  expect(card.querySelector('time').dateTime).toBe(fixture.orders.find(row => row.id === 'new').created_at)
  fireEvent.click(card)
  const details = within(screen.getByRole('main'))
  expect(details.getByText('Test soup')).toBeTruthy()
  expect(details.getByText('× 2')).toBeTruthy()
  expect(details.getByText('$15.02')).toBeTruthy()

  const order = fixture.orders.find(row => row.id === 'new')
  order.status = 'ready_for_pickup'
  const refresh = screen.getByRole('button', { name: 'Refresh' })
  fireEvent.click(refresh)
  await expectStep('Ready for Pickup')
  expect(details.getByText('Test soup')).toBeTruthy()

  order.status = 'collected'
  fireEvent.click(refresh)
  await expectStep('Collected')
  fireEvent.click(screen.getByRole('link', { name: 'Dashboard' }))
  expect(screen.getByRole('link', { name: /#new.*Collected/ })).toBeTruthy()
  expect(details.queryByText('Test soup')).toBeNull()
  expect(requests).toEqual(Array(3).fill(['GET', '/api/vendors/1/orders?list=dashboard', 'Bearer employee', 200]))
  fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'collected' } })
  fireEvent.click(await screen.findByRole('link', { name: /#new.*Collected/ }))
  expect(within(screen.getByRole('main')).getByText('Test soup')).toBeTruthy()
  await waitFor(() => expect(requests.at(-1)).toEqual(['GET', '/api/vendors/1/orders?list=dashboard', 'Bearer employee', 200]))
})

it('persists each employee action through Express and reloads the collected order and its items', async () => {
  const order = fixture.orders.find(row => row.id === 'new')
  order.id = '7d731dbd-56ef-4a36-83ec-e028b355cc33'
  openVendorQueue()
  fireEvent.click(await screen.findByRole('link', { name: new RegExp(order.id + '.*Received') }))
  const steps = [
    ['Preparing', 'preparing'],
    ['Ready for Pickup', 'ready_for_pickup'],
    ['Collected', 'collected'],
  ]
  for (const [label, status] of steps) {
    fireEvent.click(screen.getByRole('button', { name: label, exact: true }))
    await expectStep(label)
    expect(screen.getByText('Test soup')).toBeTruthy()
    expect(order.status).toBe(status)
  }
  expect(requests.filter(([method]) => method === 'GET')).toHaveLength(1)
  expect(requests.filter(([method]) => method === 'PATCH')).toEqual(
    Array(3).fill(['PATCH', '/api/vendors/1/orders/' + order.id + '/status', 'Bearer employee', 200]))
  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
  await waitFor(() => expect(requests.at(-1)).toEqual(['GET', '/api/vendors/1/orders?list=dashboard', 'Bearer employee', 200]))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Refresh' }).disabled).toBe(false))
  fireEvent.click(screen.getByRole('link', { name: 'Dashboard' }))
  expect(screen.getByRole('link', { name: new RegExp(order.id + '.*Collected') })).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'collected' } })
  fireEvent.click(await screen.findByRole('link', { name: new RegExp(order.id + '.*Collected') }))
  const details = within(screen.getByRole('main'))
  expect(details.getByText('Test soup')).toBeTruthy()
  expect(details.getByText('$15.02')).toBeTruthy()
  expect(details.getByRole('button', { name: 'Collected' }).disabled).toBe(true)
})

it('clears visible orders when a signed-in operator refreshes after their assignment is removed', async () => {
  openVendorQueue()
  fireEvent.click(await screen.findByRole('link', { name: /#new.*Received/ }))
  const details = within(screen.getByRole('main'))
  expect(details.getByText('Test soup')).toBeTruthy()
  expect(details.getByText('$15.02')).toBeTruthy()

  const previousCalls = fixture.requests.length
  expect(fixture.assignedVendorIds.delete(1)).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))

  expect((await screen.findByRole('alert')).textContent).toMatch(/do not have access/i)
  expect(requests).toEqual([
    ['GET', '/api/vendors/1/orders?list=dashboard', 'Bearer employee', 200],
    ['GET', '/api/vendors/1/orders?list=dashboard', 'Bearer employee', 403],
  ])
  const refreshCalls = fixture.requests.slice(previousCalls)
  expect(refreshCalls.map(call => call.url.pathname)).toEqual(['/auth/v1/user', '/rest/v1/profiles', '/rest/v1/vendor_staff'])
  expect(screen.queryAllByRole('link', { name: /^#\d/ })).toHaveLength(0)
  expect(details.queryByText(/#new/)).toBeNull()
  expect(details.queryByText('Test soup')).toBeNull()
  expect(details.queryByText('$15.02')).toBeNull()
})

it('recovers the latest order through the API after a failed refresh', async () => {
  openVendorQueue()
  const card = await screen.findByRole('link', { name: /#new.*Received/ })
  fireEvent.click(card)
  const refresh = screen.getByRole('button', { name: 'Refresh' })
  const readNormally = fixture.handleSupabase
  fixture.handleSupabase = (req, res) => {
    if (req.url.startsWith('/rest/v1/staff_order_queue?')) {
      res.writeHead(400, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ message: 'Test order query unavailable' }))
      return
    }
    readNormally(req, res)
  }
  fireEvent.click(refresh)
  expect((await screen.findByRole('alert')).textContent).toMatch(/refresh to try again/i)

  fixture.handleSupabase = readNormally
  fixture.orders.find(order => order.id === 'new').status = 'preparing'
  fireEvent.click(refresh)
  const details = within(screen.getByRole('main'))
  await expectStep('Preparing')
  expect(details.getByText('Test soup')).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(requests.map(request => request[3])).toEqual([200, 503, 200])
})
