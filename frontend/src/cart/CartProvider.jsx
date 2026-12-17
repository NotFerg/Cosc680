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

import { submitPickupOrder } from "../services/orderService.js";

import { useAuth } from "../auth/AuthProvider.jsx";
import { loadCart, saveCart } from "./cartSession.js";
import { checkCart } from "../services/menuService.js";

const CartContext = createContext(null);

export function CartProvider({ children }) {
  const { status, user } = useAuth();

  const [cart, setCart] = useState(INITIAL_CART_STATE);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionResult, setSubmissionResult] = useState(null);
  const [confirmationPending, setConfirmationPending] = useState(false);

  const submissionLock = useRef(false);
  const [owner, setOwner] = useState();
  const submissionGeneration = useRef(0);

  const currentId = status === "authenticated" ? (user?.id ?? null) : null;

  useLayoutEffect(() => {
    if (status === "loading") return;

    // Restore the cart when the customer changes or refreshes.
    if (owner !== currentId) {
      const saved = loadCart(currentId);

      submissionGeneration.current += 1;
      submissionLock.current = Boolean(saved?.pending);

      setOwner(currentId);

      setCart(saved?.cart ?? (owner ? INITIAL_CART_STATE : cart));

      setIsSubmitting(false);
      setConfirmationPending(false);

      // Prevent another submission if the previous outcome is unknown.
      setSubmissionResult(
        saved?.pending
          ? {
              userId: currentId,
              outcome: "unknown",
              message: "Check with the truck before placing another order.",
            }
          : null,
      );

      return;
    }

    // Save changes after the correct customer's cart is loaded.
    if (!isSubmitting) {
      saveCart(currentId, cart, submissionResult?.outcome === "unknown");
    }
  }, [status, currentId, owner, cart, isSubmitting, submissionResult]);

  const isCartLocked = isSubmitting || submissionResult?.outcome === "unknown";

  function addCartItem(vendorId, item) {
    if (submissionLock.current) return;

    setSubmissionResult(null);

    setCart((previousCart) => addItem(previousCart, vendorId, item));
  }

  function updateCartQuantity(itemNo, quantity) {
    if (submissionLock.current) return;

    setCart((previousCart) => updateQuantity(previousCart, itemNo, quantity));
  }

  function removeCartItem(itemNo) {
    if (submissionLock.current) return;

    setCart((previousCart) => removeItem(previousCart, itemNo));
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

    // Recheck the latest menu and vendor status before submitting.
    const issue = await checkCart(cart);

    // Ignore results belonging to a previous customer.
    if (requestGeneration !== submissionGeneration.current) {
      return null;
    }

    // Stop checkout if the customer needs to review something.
    if (issue) {
      if (issue.cart) {
        setCart(issue.cart);
      }

      const result = {
        outcome: "rejected",
        message: issue.message,
        userId,
      };

      setSubmissionResult(result);

      // Unlock the cart so the customer can make corrections.
      submissionLock.current = false;
      setIsSubmitting(false);

      return result;
    }
    saveCart(userId, cart, true);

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
    throw new Error("useCart must be used within a CartProvider");
  }

  return context;
}
