const MAX_INT32 = 2147483647;

export class OrderValidationError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = "OrderValidationError";
    this.status = status;
  }
}

function isPositiveInteger(value) {
  return (
    Number.isInteger(value) &&
    value > 0 &&
    value <= MAX_INT32
  );
}

export function validateOrderInput(body) {
  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body)
  ) {
    throw new OrderValidationError(
      "Invalid order request",
    );
  }

  const { vendorId, items } = body;

  if (!isPositiveInteger(vendorId)) {
    throw new OrderValidationError(
      "Invalid vendor ID",
    );
  }

  if (!Array.isArray(items) || items.length === 0) {
    throw new OrderValidationError(
      "Order must contain at least one item",
    );
  }

  const seenItems = new Set();
  const validatedItems = [];

  for (const item of items) {
    if (
      !item ||
      typeof item !== "object" ||
      Array.isArray(item)
    ) {
      throw new OrderValidationError(
        "Invalid order item",
      );
    }

    const { itemNo, quantity } = item;

    if (!isPositiveInteger(itemNo)) {
      throw new OrderValidationError(
        "Invalid menu item number",
      );
    }

    if (!isPositiveInteger(quantity)) {
      throw new OrderValidationError(
        "Invalid item quantity",
      );
    }

    if (seenItems.has(itemNo)) {
      throw new OrderValidationError(
        "Duplicate menu item",
      );
    }

    seenItems.add(itemNo);

    validatedItems.push({
      itemNo,
      quantity,
    });
  }

  return {
    vendorId,
    items: validatedItems,
  };
}
export function validateVendor(vendor, vendorStatus) {
  if (!vendor || vendor.is_published !== true) {
    throw new OrderValidationError(
      "Vendor not found",
      404,
    );
  }

  if (vendorStatus?.status !== "open") {
    throw new OrderValidationError(
      "Vendor is not accepting orders",
      409,
    );
  }
}
function toPriceCents(priceNzd) {
  if (
    typeof priceNzd !== "number" ||
    !Number.isFinite(priceNzd) ||
    priceNzd < 0
  ) {
    throw new OrderValidationError(
      "Invalid menu item price",
      500,
    );
  }

  const cents = Math.round(priceNzd * 100);

  if (
    cents / 100 !== priceNzd ||
    cents > MAX_INT32
  ) {
    throw new OrderValidationError(
      "Invalid menu item price",
      500,
    );
  }

  return cents;
}
export function validateOrderItems(order, menuItems) {
  const menuByItemNo = new Map(
    menuItems
      .filter((item) => item.vendor_id === order.vendorId)
      .map((item) => [item.item_no, item]),
  );

  const validatedItems = [];
  let totalCents = 0;

  for (const item of order.items) {
    const menuItem = menuByItemNo.get(item.itemNo);

    if (!menuItem) {
      throw new OrderValidationError(
        "Invalid menu item",
        400,
      );
    }

    if (menuItem.is_available !== true) {
      throw new OrderValidationError(
        "Menu item is unavailable",
        409,
      );
    }

    const unitPriceNzd = menuItem.price_nzd;
    // Use integer arithmetic for the total, and keep the quoted unit price in NZD.
    const subtotalCents = toPriceCents(unitPriceNzd) * item.quantity;

    if (
      !Number.isSafeInteger(subtotalCents) ||
      !Number.isSafeInteger(totalCents + subtotalCents)
    ) {
      throw new OrderValidationError(
        "Order total exceeds supported range",
        400,
      );
    }

    totalCents += subtotalCents;

    validatedItems.push({
      itemNo: item.itemNo,
      quantity: item.quantity,
      unitPriceNzd,
    });
  }

  return {
    vendorId: order.vendorId,
    items: validatedItems,
    totalCents,
  };
}
export function validateOrder(
  body,
  { vendor, vendorStatus, menuItems },
) {
  const order = validateOrderInput(body);

  validateVendor(vendor, vendorStatus);

  return validateOrderItems(order, menuItems);
}
