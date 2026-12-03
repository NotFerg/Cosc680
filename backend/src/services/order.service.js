import {
  validateOrderInput,
  validateOrder,
} from "../validators/orderValidation.js";

export function createOrderService({
  getVendor,
  getVendorStatus,
  getMenuItems,
  persistOrder,
}) {
  return async function submitOrder(
    body,
    customerId,
  ) {
    // 1. Validate request structure
    const input = validateOrderInput(body);

    // 2. Retrieve trusted database records
    const [vendor, vendorStatus, menuItems] =
      await Promise.all([
        getVendor(input.vendorId),
        getVendorStatus(input.vendorId),
        getMenuItems(input.vendorId),
      ]);

    // 3. Validate order and calculate prices
    const validatedOrder = validateOrder(input, {
      vendor,
      vendorStatus,
      menuItems,
    });

    // 4. Persist the order atomically
    const savedOrder = await persistOrder({
      customerId,
      vendorId: validatedOrder.vendorId,
      items: validatedOrder.items,
    });

    // 5. Return persisted confirmation data
    return savedOrder;
  };
}
