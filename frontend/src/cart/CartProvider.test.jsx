// @vitest-environment jsdom

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  act,
  cleanup,
  renderHook,
} from "@testing-library/react";

import {
  CartProvider,
  useCart,
} from "./CartProvider.jsx";

import { useAuth } from "../auth/AuthProvider.jsx";
import { submitPickupOrder } from "../services/orderService.js";

vi.mock("../auth/AuthProvider.jsx", () => ({
  useAuth: vi.fn(),
}));

vi.mock("../services/orderService.js", () => ({
  submitPickupOrder: vi.fn(),
}));

// Keep the account tests focused on session changes. CartFlow exercises the real checks.
vi.mock("../services/menuService.js", () => ({
  checkCart: async () => null,
}));

const ITEM = {
  item_no: 1,
  name: "Test Coffee",
  price_nzd: 5.00,
  is_available: true,
};

const ORDER_ID =
  "11111111-1111-4111-8111-111111111111";

function setGuest() {
  vi.mocked(useAuth).mockReturnValue({
    status: "unauthenticated",
    user: null,
    session: null,
  });
}

function setCustomer(userId, token = "mock-token") {
  vi.mocked(useAuth).mockReturnValue({
    status: "authenticated",
    user: { id: userId },
    session: {
      access_token: token,
      user: { id: userId },
    },
  });
}

function renderCart() {
  return renderHook(() => useCart(), {
    wrapper: CartProvider,
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  setGuest();
});

afterEach(() => {
  cleanup();
  sessionStorage.clear();
});

describe("CartProvider account isolation", () => {
  it("preserves the guest cart when the customer logs in", () => {
    const { result, rerender } = renderCart();

    act(() => {
      result.current.addCartItem(1, ITEM);
    });

    expect(result.current.cart.items).toHaveLength(1);

    setCustomer("customer-a");
    rerender();

    expect(result.current.cart.vendorId).toBe(1);
    expect(result.current.cart.items).toHaveLength(1);
    expect(result.current.cart.items[0].quantity).toBe(1);
  });

  it("clears cart and submission state when the customer logs out", async () => {
    setCustomer("customer-a");

    vi.mocked(submitPickupOrder).mockResolvedValue({
      outcome: "rejected",
      message: "Order not accepted",
    });

    const { result, rerender } = renderCart();

    act(() => {
      result.current.addCartItem(1, ITEM);
    });

    await act(async () => {
      await result.current.submitOrder(
        "mock-token",
        "customer-a"
      );
    });

    expect(result.current.submissionResult.outcome)
      .toBe("rejected");

    setGuest();
    rerender();

    expect(result.current.cart.items).toHaveLength(0);
    expect(result.current.cart.vendorId).toBeNull();
    expect(result.current.submissionResult).toBeNull();
    expect(result.current.isCartLocked).toBe(false);
    expect(result.current.isSubmitting).toBe(false);
    expect(result.current.confirmationPending).toBe(false);
  });

  it("does not transfer an unknown outcome to another customer", async () => {
    setCustomer("customer-a");

    vi.mocked(submitPickupOrder).mockResolvedValue({
      outcome: "unknown",
      message: "Order status unknown",
    });

    const { result, rerender } = renderCart();

    act(() => {
      result.current.addCartItem(1, ITEM);
    });

    await act(async () => {
      await result.current.submitOrder(
        "mock-token",
        "customer-a"
      );
    });

    expect(result.current.isCartLocked).toBe(true);

    setCustomer("customer-b");
    rerender();

    expect(result.current.cart.items).toHaveLength(0);
    expect(result.current.submissionResult).toBeNull();
    expect(result.current.isCartLocked).toBe(false);

    act(() => {
      result.current.addCartItem(1, ITEM);
    });

    expect(result.current.cart.items).toHaveLength(1);
  });

  it("ignores a previous customer's pending submission result", async () => {
    setCustomer("customer-a");

    let resolveSubmission;

    vi.mocked(submitPickupOrder).mockImplementationOnce(
      () => new Promise((resolve) => {
        resolveSubmission = resolve;
      })
    );

    const { result, rerender } = renderCart();

    act(() => {
      result.current.addCartItem(1, ITEM);
    });

    let pendingSubmission;

    await act(async () => {
      pendingSubmission = result.current.submitOrder(
        "mock-token",
        "customer-a"
      );
    });

    expect(result.current.isSubmitting).toBe(true);
    expect(submitPickupOrder).toHaveBeenCalledOnce();

    setGuest();
    rerender();

    setCustomer("customer-b");
    rerender();

    act(() => {
      result.current.addCartItem(1, ITEM);
    });

    await act(async () => {
      resolveSubmission({
        outcome: "success",
        orderId: ORDER_ID,
        status: "received",
      });

      await pendingSubmission;
    });

    expect(result.current.cart.items).toHaveLength(1);
    expect(result.current.submissionResult).toBeNull();
    expect(result.current.confirmationPending).toBe(false);
    expect(result.current.isSubmitting).toBe(false);
    expect(result.current.isCartLocked).toBe(false);
  });

  it("preserves the cart when the same customer's token changes", () => {
    setCustomer("customer-a", "original-token");

    const { result, rerender } = renderCart();

    act(() => {
      result.current.addCartItem(1, ITEM);
    });

    setCustomer("customer-a", "refreshed-token");
    rerender();

    expect(result.current.cart.items).toHaveLength(1);
    expect(result.current.cart.vendorId).toBe(1);
    expect(result.current.cart.items[0].quantity).toBe(1);
  });
});
