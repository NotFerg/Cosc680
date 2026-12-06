import { Link } from "react-router";
import { useCart } from "../cart/CartProvider.jsx";
import { isValidQuantity } from "../cart/cartState.js";

export default function CartPage() {
  const {
    cart,
    updateCartQuantity,
    removeCartItem,
  } = useCart();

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

  return (
    <section>
      <h2>Your order</h2>

      <ul className='list-group mb-3'>
        {cart.items.map((item) => (
          <li
            key={item.itemNo}
            className='list-group-item'
          >
            <h3 className='h6'>{item.name}</h3>

            <div className='d-flex align-items-center gap-2'>
              <button
                type='button'
                className='btn btn-outline-secondary btn-sm'
                aria-label={`Decrease quantity of ${item.name}`}
                disabled={item.quantity <= 1}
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
                disabled={!isValidQuantity(item.quantity + 1)}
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

      <Link
        to={`/vendors/${cart.vendorId}/menu`}
        className='btn btn-outline-primary'
      >
        Continue selecting items
      </Link>
    </section>
  );
}
