import { isValidQuantity } from "./cartState.js";
import { calculateOrderTotal } from "./orderPricing.js";

const key = "chowchurch.cart.v1";

// Retrieve the saved cart belonging to the current customer.
export function loadCart(userId) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key));

    // Prevent customers from loading another customer's cart.
    if (!userId || saved?.userId !== userId) return null;

    const { vendorId, items } = saved.cart;

    // Check that the saved cart has valid data.
    if (
      !isValidQuantity(vendorId) ||
      !Array.isArray(items) ||
      !items.length ||
      typeof saved.pending !== "boolean"
    ) {
      return null;
    }

    const seen = new Set();

    for (const item of items) {
      if (
        !isValidQuantity(item.itemNo) ||
        seen.has(item.itemNo) ||
        typeof item.name !== "string" ||
        typeof item.description !== "string"
      ) {
        return null;
      }

      seen.add(item.itemNo);
    }

    // Reuse existing price and quantity validation.
    calculateOrderTotal(items);

    return saved;
  } catch {
    // Ignore damaged or unreadable saved carts.
    return null;
  }
}

// Save the cart whenever its contents change.
export function saveCart(userId, cart, pending = false) {
  try {
    if (!userId || !cart.items.length) {
      sessionStorage.removeItem(key);
    } else {
      sessionStorage.setItem(key, JSON.stringify({ userId, cart, pending }));
    }
  } catch {
    // The cart still works in memory if storage is unavailable.
  }
}
