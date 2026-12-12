export const stages = [
  { value: 'received', label: 'Received' },
  { value: 'preparing', label: 'Preparing' },
  { value: 'ready_for_pickup', label: 'Ready for Pickup' },
  { value: 'collected', label: 'Collected' },
]

export function statusLabel(value) {
  return stages.find(stage => stage.value === value)?.label ?? 'Status unavailable'
}

export function nextStatus(value) {
  const index = stages.findIndex(stage => stage.value === value)
  return index >= 0 ? stages[index + 1]?.value : undefined
}
