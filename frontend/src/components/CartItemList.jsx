import { useCart } from "../cart/CartProvider.jsx";
import { isValidQuantity } from "../cart/cartState.js";
import {
  calculateItemSubtotal,
  formatPrice,
  priceToCents,
} from "../cart/orderPricing.js";

export default function CartItemList({ pricingError }) {
  const { cart, updateCartQuantity, removeCartItem, isCartLocked } = useCart();

  return (
    <ul className='list-group mb-3'>
      {cart.items.map((item) => (
        <li
          key={item.itemNo}
          className='list-group-item d-flex align-items-start gap-5 bg-transparent border-0'
        >
          <span
            className='rounded-3 bg-dark flex-shrink-0'
            style={{ width: "3.5rem", height: "3.5rem" }}
            aria-hidden='true'
          />

          <div className='flex-grow-1'>
            <h3 className='albert-sans-300'>{item.name}</h3>
            {item.description && (
              <p className='small albert-sans-300 mb-2'>{item.description}</p>
            )}
            {!pricingError && (
              <p className='small albert-sans-300'>
                {formatPrice(priceToCents(item.priceNzd))} each
              </p>
            )}
            {!pricingError && (
              <div className='albert-sans-400'>
                <span className=''>Subtotal</span>
                <p className='mb-0'>
                  {formatPrice(calculateItemSubtotal(item))}
                </p>
              </div>
            )}

            <div className='d-flex align-items-center gap-2 mb-2'>
              <button
                type='button'
                className='btn btn-outline-secondary btn-sm'
                aria-label={`Decrease quantity of ${item.name}`}
                disabled={isCartLocked || item.quantity <= 1}
                onClick={() =>
                  updateCartQuantity(item.itemNo, item.quantity - 1)
                }
              >
                -
              </button>

              <span className='px-2'>{item.quantity}</span>

              <button
                type='button'
                className='btn btn-outline-secondary btn-sm'
                aria-label={`Increase quantity of ${item.name}`}
                disabled={isCartLocked || !isValidQuantity(item.quantity + 1)}
                onClick={() =>
                  updateCartQuantity(item.itemNo, item.quantity + 1)
                }
              >
                +
              </button>

              <button
                type='button'
                className='btn btn-outline-danger btn-sm ms-auto'
                aria-label={`Remove ${item.name}`}
                disabled={isCartLocked}
                onClick={() => removeCartItem(item.itemNo)}
              >
                Remove
              </button>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
