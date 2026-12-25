export class VendorUnavailableError extends Error {}
import { calculateOrderTotal } from "../cart/orderPricing.js";

function vendorsUrl() {
  const base = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");
  return `${base}/api/vendors`;
}

async function fetchVendorResource(vendorId, suffix, signal) {
  const response = await fetch(
    `${vendorsUrl()}/${encodeURIComponent(vendorId)}${suffix}`,
    {
      signal,
      cache: "no-store",
    },
  );
  if (response.status === 404) {
    throw new VendorUnavailableError("Vendor unavailable.");
  }
  if (!response.ok) {
    throw new Error(
      `Could not load vendor information (HTTP ${response.status}).`,
    );
  }

  return response.json();
}

export async function fetchVendorDetails(vendorId, signal) {
  const details = await fetchVendorResource(vendorId, "", signal);
  if (
    details?.id !== Number(vendorId) ||
    typeof details.name !== "string" ||
    !details.name.trim()
  ) {
    throw new Error("Invalid vendor details response.");
  }
  return details;
}

export async function fetchVendorMenu(vendorId, signal) {
  const menu = await fetchVendorResource(vendorId, "/menu", signal);
  if (!Array.isArray(menu)) throw new Error("Invalid vendor menu response.");
  return menu;
}

export async function fetchVendors(signal) {
  const response = await fetch(vendorsUrl(), {
    signal,
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(
      `Could not load vendor information (HTTP ${response.status}).`,
    );
  }

  const vendors = await response.json();

  if (!Array.isArray(vendors)) {
    throw new Error("Invalid vendor list.");
  }

  return vendors;
}

export async function checkCart(cart) {
  try {
    const signal = AbortSignal.timeout(10000);

    // Retrieve the status and menu together.
    const [vendor, menu] = await Promise.all([
      fetchVendorDetails(cart.vendorId, signal),
      fetchVendorMenu(cart.vendorId, signal),
    ]);

    // Only open vendors can take orders.
    if (vendor.status !== "open") {
      return {
        message: "This truck is not accepting orders right now.",
      };
    }

    const items = [];
    let changed = false;

    // Compare every cart item with the latest menu.
    for (const item of cart.items) {
      const fresh = menu.find((row) => row.item_no === item.itemNo);

      // If item have been removed or sold out.
      if (fresh?.is_available !== true) {
        return {
          message: `${item.name} is unavailable. Remove it to continue.`,
        };
      }

      if (typeof fresh.name !== "string" || !fresh.name.trim()) {
        return {
          message: "Could not verify this item. Please try again.",
        };
      }

      // Detect changes since the customer added the item.
      if (fresh.price_nzd !== item.priceNzd || fresh.name !== item.name) {
        changed = true;
      }

      items.push({
        ...item,
        priceNzd: fresh.price_nzd,
        name: fresh.name,
      });
    }

    // Give customer time to review the new total.
    if (changed) {
      calculateOrderTotal(items);

      return {
        cart: { ...cart, items },
        message:
          "Menu details or prices changed. Review the new total before placing your order.",
      };
    }

    // Everything is still valid.
    return null;
  } catch {
    return {
      message:
        "Could not check this menu. No order was sent. Please try again.",
    };
  }
}
