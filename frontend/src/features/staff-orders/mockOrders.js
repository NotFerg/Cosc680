// Personal mock response. Field names and pricing rules await team agreement.
// All monetary amounts are integer NZD cents. Customization quantities and
// price adjustments apply to ONE unit of the containing order item.
export const mockOrders = [
  {
    id: 'mock-order-101', reference: '101', truckId: 'mock-truck-1',
    status: 'received', receivedAt: '2026-11-25T12:01:00+13:00', currency: 'NZD',
    items: [
      {
        id: '101-item-1', name: 'Chicken burger', quantity: 1,
        baseUnitPriceCents: 1200, customizations: [],
        unitPriceCents: 1200, lineTotalCents: 1200,
      },
    ],
    note: '', totalCents: 1200,
  },
  {
    id: 'mock-order-102', reference: '102', truckId: 'mock-truck-1',
    status: 'preparing', receivedAt: '2026-11-25T12:03:00+13:00', currency: 'NZD',
    items: [
      {
        id: '102-item-1', name: 'Chicken burger', quantity: 2,
        baseUnitPriceCents: 1200,
        customizations: [
          { name: 'Extra cheese', quantity: 2, unitPriceAdjustmentCents: 100 },
          { name: 'Extra ham', quantity: 2, unitPriceAdjustmentCents: 0 },
          { name: 'Extra salad', quantity: 1, unitPriceAdjustmentCents: 0 },
          { name: 'No ketchup', quantity: 1, unitPriceAdjustmentCents: 0 },
          { name: 'No onion', quantity: 1, unitPriceAdjustmentCents: 0 },
        ],
        unitPriceCents: 1400, lineTotalCents: 2800,
      },
      {
        id: '102-item-2', name: 'Fries', quantity: 1,
        baseUnitPriceCents: 500, customizations: [],
        unitPriceCents: 500, lineTotalCents: 500,
      },
    ],
    note: 'Please pack the fries separately.', totalCents: 3300,
  },
  {
    id: 'mock-order-103', reference: '103', truckId: 'mock-truck-1',
    status: 'received', receivedAt: '2026-11-25T12:05:00+13:00', currency: 'NZD',
    items: [
      {
        id: '103-item-1', name: 'Chicken burger', quantity: 1,
        baseUnitPriceCents: 1200, customizations: [],
        unitPriceCents: 1200, lineTotalCents: 1200,
      },
      {
        id: '103-item-2', name: 'Chicken burger', quantity: 1,
        baseUnitPriceCents: 1200,
        customizations: [
          { name: 'Extra chicken patty', quantity: 1, unitPriceAdjustmentCents: 300 },
          { name: 'Extra lettuce', quantity: 2, unitPriceAdjustmentCents: 50 },
        ],
        unitPriceCents: 1600, lineTotalCents: 1600,
      },
    ],
    note: 'Please label the customized burger.', totalCents: 2800,
  },
  {
    id: 'mock-order-104', reference: '104', truckId: 'mock-truck-1',
    status: 'received', receivedAt: '2026-11-25T12:07:00+13:00', currency: 'NZD',
    items: [
      {
        id: '104-item-1', name: 'Fries', quantity: 2,
        baseUnitPriceCents: 500,
        customizations: [
          { name: 'No salt', quantity: 1, unitPriceAdjustmentCents: 0 },
        ],
        unitPriceCents: 500, lineTotalCents: 1000,
      },
    ],
    note: '', totalCents: 1000,
  },
  {
    id: 'mock-order-105', reference: '105', truckId: 'mock-truck-1',
    status: 'preparing', receivedAt: '2026-11-25T12:07:00+13:00', currency: 'NZD',
    items: [
      {
        id: '105-item-1', name: 'Lemonade', quantity: 3,
        baseUnitPriceCents: 400, customizations: [],
        unitPriceCents: 400, lineTotalCents: 1200,
      },
    ],
    note: 'We will collect together.', totalCents: 1200,
  },
  {
    id: 'mock-order-109', reference: '109', truckId: 'mock-truck-1',
    status: 'received', receivedAt: '2026-11-25T12:00:00+13:00', currency: 'NZD',
    items: [
      {
        id: '109-item-1', name: 'Vegetable burger', quantity: 1,
        baseUnitPriceCents: 1000, customizations: [],
        unitPriceCents: 1000, lineTotalCents: 1000,
      },
    ],
    note: '', totalCents: 1000,
  },
  {
    id: 'mock-order-100', reference: '100', truckId: 'mock-truck-1',
    status: 'collected', receivedAt: '2026-11-25T11:50:00+13:00', currency: 'NZD',
    items: [
      {
        id: '100-item-1', name: 'Lemonade', quantity: 1,
        baseUnitPriceCents: 400, customizations: [],
        unitPriceCents: 400, lineTotalCents: 400,
      },
    ],
    note: '', totalCents: 400,
  },
]
