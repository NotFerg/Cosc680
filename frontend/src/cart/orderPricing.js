import { isValidQuantity } from "./cartState.js";

export function priceToCents(priceNzd) {
  if (
    typeof priceNzd !== "number" ||
    !Number.isFinite(priceNzd) ||
    priceNzd < 0
  ) {
    throw new Error("Invalid item price");
  }

  const cents = Math.round(priceNzd * 100);

  if (
    !Number.isSafeInteger(cents) ||
    Math.abs(priceNzd * 100 - cents) > 0.000001
  ) {
    throw new Error("Invalid item price");
  }

  return cents;
}

export function calculateItemSubtotal(item) {
  if (!isValidQuantity(item.quantity)) {
    throw new Error("Invalid item quantity");
  }

  const unitPriceCents = priceToCents(item.priceNzd);

  const subtotalCents =
    unitPriceCents * item.quantity;

  if (!Number.isSafeInteger(subtotalCents)) {
    throw new Error("Item subtotal exceeds supported range");
  }

  return subtotalCents;
}

export function calculateOrderTotal(items) {
  return items.reduce((totalCents, item) => {
    const nextTotal =
      totalCents + calculateItemSubtotal(item);

    if (!Number.isSafeInteger(nextTotal)) {
      throw new Error("Order total exceeds supported range");
    }

    return nextTotal;
  }, 0);
}

const priceFormat = new Intl.NumberFormat("en-NZ", {
  style: "currency",
  currency: "NZD",
});

export function formatPrice(cents) {
  if (!Number.isSafeInteger(cents) || cents < 0) {
    throw new Error("Invalid price in cents");
  }

  return priceFormat.format(cents / 100);
}
