import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import {
  INITIAL_CART_STATE,
  addItem,
  updateQuantity,
  removeItem,
} from "./cartState.js";

import {
  submitPickupOrder,
} from "../services/orderService.js";

import { useAuth } from "../auth/AuthProvider.jsx";

const CartContext = createContext(null);

export function CartProvider({ children }) {
  const { status, user } = useAuth();

  const [cart, setCart] = useState(INITIAL_CART_STATE);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionResult, setSubmissionResult] = useState(null);
  const [confirmationPending, setConfirmationPending] = useState(false);

  const submissionLock = useRef(false);
  const previousUserId = useRef(null);
  const submissionGeneration = useRef(0);

  useLayoutEffect(() => {
    if (status === "loading") {
      return;
    }

    const currentUserId =
      status === "authenticated"
        ? user?.id ?? null
        : null;

    if (
      previousUserId.current !== null &&
      previousUserId.current !== currentUserId
    ) {
      submissionGeneration.current += 1;
      submissionLock.current = false;

      setCart(INITIAL_CART_STATE);
      setIsSubmitting(false);
      setSubmissionResult(null);
      setConfirmationPending(false);
    }

    previousUserId.current = currentUserId;
  }, [status, user?.id]);

  const isCartLocked =
    isSubmitting ||
    submissionResult?.outcome === "unknown";

  function addCartItem(vendorId, item) {
    if (submissionLock.current) return;

    setSubmissionResult(null);

    setCart((previousCart) =>
      addItem(previousCart, vendorId, item)
    );
  }

  function updateCartQuantity(itemNo, quantity) {
    if (submissionLock.current) return;

    setCart((previousCart) =>
      updateQuantity(previousCart, itemNo, quantity)
    );
  }

  function removeCartItem(itemNo) {
    if (submissionLock.current) return;

    setCart((previousCart) =>
      removeItem(previousCart, itemNo)
    );
  }

  function clearCart() {
    if (submissionLock.current) return;

    setCart(INITIAL_CART_STATE);
  }

  async function submitOrder(accessToken, userId) {
    if (
      submissionLock.current ||
      cart.items.length === 0 ||
      typeof userId !== "string" ||
      !userId
    ) {
      return null;
    }

    submissionLock.current = true;
    const requestGeneration = submissionGeneration.current;

    setIsSubmitting(true);
    setSubmissionResult(null);
    setConfirmationPending(false);

    const order = {
      vendorId: cart.vendorId,
      items: cart.items.map((item) => ({
        itemNo: item.itemNo,
        quantity: item.quantity,
      })),
    };

    let result;

    try {
      result = await submitPickupOrder(order, accessToken);
    } catch {
      result = {
        outcome: "unknown",
        message:
          "We couldn't confirm whether your order was received. " +
          "Please check before submitting another order.",
      };
    }

    if (requestGeneration !== submissionGeneration.current) {
      return null;
    }

    setSubmissionResult({
      ...result,
      userId,
    });

    if (result.outcome === "success") {
      setCart(INITIAL_CART_STATE);
      setConfirmationPending(true);
    }

    if (result.outcome !== "unknown") {
      submissionLock.current = false;
    }

    setIsSubmitting(false);

    return result;
  }

  return (
    <CartContext.Provider
      value={{
        cart,
        addCartItem,
        updateCartQuantity,
        removeCartItem,
        clearCart,
        isSubmitting,
        submissionResult,
        isCartLocked,
        submitOrder,
        confirmationPending,
        setConfirmationPending,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);

  if (context === null) {
    throw new Error(
      "useCart must be used within a CartProvider"
    );
  }

  return context;
}
