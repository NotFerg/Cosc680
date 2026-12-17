const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? "")
  .replace(/\/$/, "");

const REQUEST_TIMEOUT_MS = 15000;

const UNKNOWN_MESSAGE =
  "We couldn't confirm whether your order was received. " +
  "Your order may have been accepted. " +
  "Please check before submitting another order.";

const REJECTION_MESSAGES = Object.freeze({
  400: "Please review your order and try again.",
  401: "Your session could not be verified. Please sign in again.",
  403: "You do not have permission to submit this order.",
  404: "The selected vendor could not be found.",
  409: "Some items or the vendor are no longer available. Please review your order.",
});

function rejectedResult(message) {
  return {
    outcome: "rejected",
    message,
  };
}

function unknownResult() {
  return {
    outcome: "unknown",
    message: UNKNOWN_MESSAGE,
  };
}

export async function submitPickupOrder(order, accessToken) {
  if (typeof accessToken !== "string" || !accessToken.trim()) {
    return rejectedResult(REJECTION_MESSAGES[401]);
  }

  let response;

  try {
    response = await fetch(`${apiBaseUrl}/api/orders`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(order),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    return unknownResult();
  }

  if (response.status === 201) {
    try {
      const data = await response.json();

      if (
        typeof data?.orderId !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.orderId) ||
        data.status !== "received"
      ) {
        return unknownResult();
      }

      return {
        outcome: "success",
        orderId: data.orderId,
        status: data.status,
      };
    } catch {
      return unknownResult();
    }
  }

  if (Object.hasOwn(REJECTION_MESSAGES, response.status)) {
    return rejectedResult(REJECTION_MESSAGES[response.status]);
  }

  return unknownResult();
}

const ORDER_HISTORY_UNAVAILABLE =
  "We couldn't load your orders. Please try again.";
const ORDER_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class OrderHistoryError extends Error {
  constructor(message = ORDER_HISTORY_UNAVAILABLE) {
    super(message);
    this.name = "OrderHistoryError";
  }
}

function toHistoryEntry(order) {
  if (
    typeof order?.orderId !== "string" ||
    !ORDER_ID_PATTERN.test(order.orderId) ||
    typeof order.createdAt !== "string" ||
    Number.isNaN(Date.parse(order.createdAt))
  ) {
    throw new OrderHistoryError();
  }

  return {
    id: order.orderId,
    status: typeof order.status === "string" ? order.status : null,
    vendorName: typeof order.vendorName === "string" ? order.vendorName : null,
    createdAt: order.createdAt,
  };
}

/**
 * Loads the signed-in customer's previous orders, newest first.
 * Resolves to an array; rejects with OrderHistoryError (safe message).
 */
export async function fetchOrderHistory(accessToken, { signal } = {}) {
  if (typeof accessToken !== "string" || !accessToken.trim()) {
    throw new OrderHistoryError(REJECTION_MESSAGES[401]);
  }

  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  let response;

  try {
    response = await fetch(`${apiBaseUrl}/api/orders`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new OrderHistoryError();
  }

  if (response.status === 401) {
    throw new OrderHistoryError(REJECTION_MESSAGES[401]);
  }
  if (!response.ok) throw new OrderHistoryError();

  let data;
  try {
    data = await response.json();
  } catch {
    throw new OrderHistoryError();
  }

  if (!Array.isArray(data?.orders)) throw new OrderHistoryError();

  return data.orders.map(toHistoryEntry);
}
