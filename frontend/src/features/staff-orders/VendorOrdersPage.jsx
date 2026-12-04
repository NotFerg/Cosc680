import { useMemo, useState } from 'react'
import { useParams } from 'react-router'
import { useAuth } from '../../auth/AuthProvider.jsx'
import StaffOrderWorkspace from './StaffOrderWorkspace.jsx'
import { nextStatus } from './orderStatus.js'

async function requestOrders(url, token, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, ...options.headers },
    cache: 'no-store',
  })
  if (!response.ok) {
    const error = new Error('Order request failed')
    error.status = response.status
    throw error
  }
  return response.json()
}

export default function VendorOrdersPage() {
  const { vendorId } = useParams()
  const { user, session } = useAuth()
  const [list, setList] = useState('active')
  const token = session.access_token
  const base = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')
  const url = `${base}/api/vendors/${encodeURIComponent(vendorId)}/orders`
  const source = useMemo(() => ({
    list() {
      const query = list === 'completed' ? '?list=completed' : ''
      return requestOrders(url + query, token)
    },
    nextStatus,
    updateStatus(id, status) {
      return requestOrders(`${url}/${encodeURIComponent(id)}/status`, token, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
    },
  }), [url, token, list])

  return <StaffOrderWorkspace key={`${user.id}:${vendorId}:${list}`} source={source} list={list} onListChange={setList} />
}
