import { useEffect } from "react";
import { Link, useNavigate } from "react-router";
import { useAuth } from "../auth/AuthProvider.jsx";
import { OrderSubmissionFeedback } from "../components/OrderSubmissionFeedback.jsx";
import { useCart } from "../cart/CartProvider.jsx";
import { isValidQuantity } from "../cart/cartState.js";
import {
  priceToCents,
  calculateItemSubtotal,
  calculateOrderTotal,
  formatPrice,
} from "../cart/orderPricing.js";
import Button from "../components/Button.jsx";
import CartItemRow from "../components/CartItemRow.jsx";

export default function CartPage() {
  const {
    cart,
    clearCart,
    updateCartQuantity,
    removeCartItem,
    isSubmitting,
    submissionResult,
    isCartLocked,
    submitOrder,
    confirmationPending,
    setConfirmationPending,
  } = useCart();

  const { status, session } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (
      confirmationPending &&
      status === "authenticated" &&
      submissionResult?.outcome === "success" &&
      submissionResult.userId === session?.user?.id &&
      cart.items.length === 0
    ) {
      setConfirmationPending(false);

      navigate(`/orders/${submissionResult.orderId}/confirmation`, {
        replace: true,
      });
    }
  }, [
    confirmationPending,
    submissionResult,
    status,
    session?.user?.id,
    cart.items.length,
    navigate,
    setConfirmationPending,
  ]);

  if (cart.items.length === 0) {
    return (
      <div className='container d-flex flex-column align-items-center py-3'>
        <h2 className='bagel-fat-one-regular mt-5'>Your order</h2>
        <p className='albert-sans-400'>Your order is empty.</p>
        <Button text='Browse Vendors' link='/vendors' />
      </div>
    );
  }

  let totalCents = null;
  let pricingError = false;

  try {
    totalCents = calculateOrderTotal(cart.items);
  } catch {
    pricingError = true;
  }

  function handleClearCart() {
    if (window.confirm("Remove all items from your cart?")) {
      clearCart();
    }
  }

  async function handlePlaceOrder() {
    if (
      isCartLocked ||
      pricingError ||
      cart.items.length === 0 ||
      status === "loading"
    ) {
      return;
    }

    if (status === "unauthenticated") {
      navigate("/login", {
        state: { returnTo: "/cart" },
      });
      return;
    }

    if (status !== "authenticated" || !session?.access_token) {
      return;
    }

    await submitOrder(session.access_token, session.user.id);
  }

  return (
    <section>
      <div className='d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3 px-2 py-2'>
        <h2 className='bagel-fat-one-regular mb-0'>Review your order</h2>
        <button
          type='button'
          className='btn btn-outline-danger btn-sm'
          disabled={isCartLocked}
          onClick={handleClearCart}
        >
          Clear cart
        </button>
      </div>
      <ul className='list-group mb-3'>
        {cart.items.map((item) => (
          <CartItemRow
            key={item.itemNo}
            item={item}
            pricingError={pricingError}
            isCartLocked={isCartLocked}
            updateCartQuantity={updateCartQuantity}
            removeCartItem={removeCartItem}
          />
        ))}
      </ul>
      {pricingError ? (
        <div className='alert alert-danger' role='alert'>
          Unable to calculate your order price. Please check your selected
          items.
        </div>
      ) : (
        <div className='container'>
          <div className='row align-items-center'>
            <div className='col-6'>
              <h1 className='albert-sans-400'>{formatPrice(totalCents)}</h1>
              <p className='albert-sans-400'>Subtotal</p>
            </div>

            <div className='col-6 text-end'>
              <button
                type='button'
                className='btn landing__btn '
                disabled={isCartLocked || pricingError || status === "loading"}
                onClick={handlePlaceOrder}
              >
                {isSubmitting ? "Placing order..." : "Place order"}
              </button>
            </div>
            {!isCartLocked && (
              <Link
                to={`/vendors/${cart.vendorId}/menu`}
                className='text-center'
              >
                Continue selecting items
              </Link>
            )}
          </div>
        </div>
      )}

      <OrderSubmissionFeedback result={submissionResult} />

      {submissionResult?.outcome === "unknown" && (
        <p className='text-body-secondary'>
          Please contact the food truck to confirm whether your order was
          received before placing another order.
        </p>
      )}
    </section>
  );
}
