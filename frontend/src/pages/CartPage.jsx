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


export default function CartPage() {
  const {
    cart,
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

      navigate(
        `/orders/${submissionResult.orderId}/confirmation`,
        { replace: true }
      );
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
      <section>
        <h2>Your order</h2>
        <p>Your order is empty.</p>

        <Link to='/vendors' className='btn btn-primary'>
          Browse vendors
        </Link>
      </section>
    );
  }

  let totalCents = null;
  let pricingError = false;

  try {
    totalCents = calculateOrderTotal(cart.items);
  } catch {
    pricingError = true;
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

    if (
      status !== "authenticated" ||
      !session?.access_token
    ) {
      return;
    }

    await submitOrder(
      session.access_token,
      session.user.id
    );
  }

  return (
    <section>
      <h2>Review your order</h2>

      <ul className='list-group mb-3'>
        {cart.items.map((item) => (
          <li
            key={item.itemNo}
            className='list-group-item'
          >
            <div className='d-flex justify-content-between gap-3'>
              <div>
                <h3 className='h6'>{item.name}</h3>

                {!pricingError && (
                  <p className='small text-body-secondary mb-2'>
                    {formatPrice(priceToCents(item.priceNzd))} each
                  </p>
                )}
              </div>

              {!pricingError && (
                <div className='text-end'>
                  <span className='small text-body-secondary'>
                    Subtotal
                  </span>
                  <p className='fw-semibold mb-0'>
                    {formatPrice(calculateItemSubtotal(item))}
                  </p>
                </div>
              )}
            </div>

            <div className='d-flex align-items-center gap-2'>
              <button
                type='button'
                className='btn btn-outline-secondary btn-sm'
                aria-label={`Decrease quantity of ${item.name}`}
                disabled={isCartLocked || item.quantity <= 1}
                onClick={() =>
                  updateCartQuantity(
                    item.itemNo,
                    item.quantity - 1
                  )
                }
              >
                -
              </button>

              <span className='px-2'>
                {item.quantity}
              </span>

              <button
                type='button'
                className='btn btn-outline-secondary btn-sm'
                aria-label={`Increase quantity of ${item.name}`}
                disabled={
                  isCartLocked ||
                  !isValidQuantity(item.quantity + 1)
                }
                onClick={() =>
                  updateCartQuantity(
                    item.itemNo,
                    item.quantity + 1
                  )
                }
              >
                +
              </button>

              <button
                type='button'
                className='btn btn-outline-danger btn-sm ms-auto'
                aria-label={`Remove ${item.name}`}
                disabled={isCartLocked}
                onClick={() =>
                  removeCartItem(item.itemNo)
                }
              >
                Remove
              </button>
            </div>
          </li>
        ))}
      </ul>

      {pricingError ? (
        <div className='alert alert-danger' role='alert'>
          Unable to calculate your order price.
          Please check your selected items.
        </div>
      ) : (
        <div className='border-top pt-3 mb-3'>
          <div className='d-flex justify-content-between align-items-center'>
            <h3 className='h5 mb-0'>Total price (NZD)</h3>

            <span className='h5 fw-bold mb-0'>
              {formatPrice(totalCents)}
            </span>
          </div>

          <p className='small text-body-secondary mt-2 mb-0'>
            Please review your items and quantities before
            placing your order.
          </p>
        </div>
      )}

      <OrderSubmissionFeedback result={submissionResult} />

      {submissionResult?.outcome === "unknown" && (
        <p className='text-body-secondary'>
          Please contact the food truck to confirm whether
          your order was received before placing another order.
        </p>
      )}

      <div className='mb-3'>
        <button
          type='button'
          className='btn btn-primary'
          disabled={
            isCartLocked ||
            pricingError ||
            status === "loading"
          }
          onClick={handlePlaceOrder}
        >
          {isSubmitting
            ? "Placing order..."
            : "Place order"}
        </button>
      </div>

      {!isCartLocked && (
        <Link
          to={`/vendors/${cart.vendorId}/menu`}
          className='btn btn-outline-primary'
        >
          Continue selecting items
        </Link>
      )}
    </section>
  );
}
