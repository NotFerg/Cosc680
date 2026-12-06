import {
  createContext,
  useContext,
  useState,
} from "react";

import {
  INITIAL_CART_STATE,
  addItem,
  updateQuantity,
  removeItem,
} from "./cartState.js";

const CartContext = createContext(null);

export function CartProvider({ children }) {
  const [cart, setCart] = useState(INITIAL_CART_STATE);

  function addCartItem(vendorId, item) {
    setCart((previousCart) =>
      addItem(previousCart, vendorId, item)
    );
  }

  function updateCartQuantity(itemNo, quantity) {
    setCart((previousCart) =>
      updateQuantity(previousCart, itemNo, quantity)
    );
  }

  function removeCartItem(itemNo) {
    setCart((previousCart) =>
      removeItem(previousCart, itemNo)
    );
  }

  function clearCart() {
    setCart(INITIAL_CART_STATE);
  }

  return (
    <CartContext.Provider
      value={{
        cart,
        addCartItem,
        updateCartQuantity,
        removeCartItem,
        clearCart,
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
