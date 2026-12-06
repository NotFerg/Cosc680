export const INITIAL_CART_STATE = {
  vendorId: null,
  items: [],
};

const MAX_QUANTITY = 2147483647;

export function isValidQuantity(quantity) {
  return (
    Number.isInteger(quantity) &&
    quantity > 0 &&
    quantity <= MAX_QUANTITY
  );
}

export function addItem(cart, vendorId, item) {
  if (item?.is_available !== true) {
    return cart;
  }

  const id = Number(vendorId);

  if (!Number.isInteger(id) || id <= 0 || id > MAX_QUANTITY) {
    return cart;
  }

  if (!isValidQuantity(item.item_no)) {
    return cart;
  }

  if (cart.vendorId !== null && cart.vendorId !== id) {
    return cart;
  }

  const existingItem = cart.items.find(
    (entry) => entry.itemNo === item.item_no
  );

  if (existingItem) {
    const quantity = existingItem.quantity + 1;

    if (!isValidQuantity(quantity)) {
      return cart;
    }

    return {
      ...cart,
      items: cart.items.map((entry) =>
        entry.itemNo === item.item_no
          ? { ...entry, quantity }
          : entry
      ),
    };
  }

  return {
    vendorId: id,
    items: [
      ...cart.items,
      {
        itemNo: item.item_no,
        name: item.name,
        priceNzd: item.price_nzd,
        quantity: 1,
      },
    ],
  };
}

export function updateQuantity(cart, itemNo, quantity) {
  if (!isValidQuantity(quantity)) {
    return cart;
  }

  if (!cart.items.some((entry) => entry.itemNo === itemNo)) {
    return cart;
  }

  return {
    ...cart,
    items: cart.items.map((entry) =>
      entry.itemNo === itemNo
        ? { ...entry, quantity }
        : entry
    ),
  };
}

export function removeItem(cart, itemNo) {
  const items = cart.items.filter(
    (entry) => entry.itemNo !== itemNo
  );

  if (items.length === cart.items.length) {
    return cart;
  }

  return {
    vendorId: items.length === 0 ? null : cart.vendorId,
    items,
  };
}
