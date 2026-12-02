import StaffOrders from './StaffOrders.jsx'
import { mockOrders } from './mockOrders.js'

export default function StaffOrdersPreview({ orders = mockOrders }) {
  return <StaffOrders orders={orders} preview />
}
