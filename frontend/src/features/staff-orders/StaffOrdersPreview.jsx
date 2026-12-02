import { useState } from 'react'
import StaffOrders from './StaffOrders.jsx'
import StaffOrderWorkspace from './StaffOrderWorkspace.jsx'
import { mockOrders } from './mockOrders.js'

const scenarios = {
  normal: ['Normal operation', ''],
  refresh: ['Queue refresh fails', 'Press Refresh. The current queue stays visible. Press Refresh again to recover.'],
  details: ['Order details fail', 'Open Order 103 to see a loading error. Use Refresh to reload the queue and selected order, or Retry details to reload just this order.'],
  update: ['Status update fails', 'Open Order 101 and choose Preparing. Refresh to check its saved status.'],
  conflict: ['Order already collected', 'Open Order 102 and choose Ready for Pickup. Refresh, then find it under Completed orders.'],
}

function createPreviewSource(scenario) {
  let failurePending = true
  function failOnce(operation) {
    if (failurePending && scenario === operation) {
      failurePending = false
      throw new Error('Simulated request failure')
    }
  }
  // Simulate changes already saved elsewhere while the initial queue was open.
  const latest = mockOrders.map(order => order.reference === '102' ? { ...order, status: 'Completed' } : order)
  latest.push({ ...mockOrders[0], id: 'mock-order-110', reference: '110', receivedAt: '2026-11-25T12:30:00+13:00' })
  let snapshot = mockOrders.slice()
  const stages = ['Pending', 'Preparing', 'Ready for Pickup', 'Completed']
  return {
    list: async () => {
      failOnce('refresh')
      snapshot = latest
      return [...snapshot]
    },
    async details(id, { retry = false } = {}) {
      if (scenario === 'details' && id === 'mock-order-103' && !retry) {
        throw new Error('Simulated order details failure')
      }
      return snapshot.find(order => order.id === id)
    },
    nextStatus: status => stages.includes(status) && stages[stages.indexOf(status) + 1],
    async updateStatus(id, status) {
      if (id === 'mock-order-101') failOnce('update')
      const index = latest.findIndex(order => order.id === id)
      if (index < 0 || this.nextStatus(latest[index].status) !== status) throw new Error('Order changed')
      latest[index] = { ...latest[index], status }
      snapshot = snapshot.map(order => order.id === id ? latest[index] : order)
      return latest[index]
    },
  }
}

function ScenarioWorkspace({ scenario, children }) {
  const [source] = useState(() => createPreviewSource(scenario))
  return <StaffOrderWorkspace source={source} initialOrders={mockOrders} preview>{children}</StaffOrderWorkspace>
}

export default function StaffOrdersPreview({ orders }) {
  const [scenario, setScenario] = useState('normal')
  if (orders !== undefined) return <StaffOrders orders={orders} preview />
  return <ScenarioWorkspace key={scenario} scenario={scenario}>
    <aside className="staff-preview-controls" aria-label="Preview controls">
      <label>Preview scenario <select value={scenario} onChange={event => setScenario(event.target.value)}>
        {Object.entries(scenarios).map(([value, [label]]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      {scenarios[scenario][1] && <p>{scenarios[scenario][1]}</p>}
    </aside>
  </ScenarioWorkspace>
}
