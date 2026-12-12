import { describe, expect, it } from "vitest";

import {
  INITIAL_CART_STATE,
  isValidQuantity,
  addItem,
  updateQuantity,
  removeItem,
} from "./cartState.js";

const availableItem = {
  item_no: 3,
  name: "Short Black",
  price_nzd: 4.2,
  is_available: true,
};

const unavailableItem = {
  item_no: 4,
  name: "Long Black",
  price_nzd: 5.2,
  is_available: false,
};

describe("Cart state", () => {
  it("adds an available menu item", () => {
    const cart = addItem(
      INITIAL_CART_STATE,
      1,
      availableItem
    );

    expect(cart.vendorId).toBe(1);
    expect(cart.items).toEqual([
      {
        itemNo: 3,
        name: "Short Black",
        description: "",
        priceNzd: 4.2,
        quantity: 1,
      },
    ]);

    expect(INITIAL_CART_STATE.items).toEqual([]);
  });

  it("keeps the menu description in the cart", () => {
    const item = { ...availableItem, description: "Double espresso" };
    const cart = addItem(INITIAL_CART_STATE, 1, item);
    expect(cart.items[0].description).toBe(item.description);
  });

  it("increments quantity when adding the same item", () => {
    const cart = addItem(
      INITIAL_CART_STATE,
      1,
      availableItem
    );

    const updatedCart = addItem(cart, 1, availableItem);

    expect(updatedCart.items).toHaveLength(1);
    expect(updatedCart.items[0].quantity).toBe(2);
    expect(cart.items[0].quantity).toBe(1);
  });

  it("rejects unavailable menu items", () => {
    const cart = addItem(
      INITIAL_CART_STATE,
      1,
      unavailableItem
    );

    expect(cart).toBe(INITIAL_CART_STATE);
  });

  it("updates an item to a valid quantity", () => {
    const cart = addItem(
      INITIAL_CART_STATE,
      1,
      availableItem
    );

    const updatedCart = updateQuantity(cart, 3, 5);

    expect(updatedCart.items[0].quantity).toBe(5);
    expect(cart.items[0].quantity).toBe(1);
  });

  it("rejects invalid quantities", () => {
    const cart = addItem(
      INITIAL_CART_STATE,
      1,
      availableItem
    );

    const invalidQuantities = [
      0,
      -1,
      1.5,
      "3",
      NaN,
      Infinity,
      2147483648,
    ];

    for (const quantity of invalidQuantities) {
      expect(isValidQuantity(quantity)).toBe(false);
      expect(updateQuantity(cart, 3, quantity)).toBe(cart);
    }

    expect(isValidQuantity(1)).toBe(true);
    expect(isValidQuantity(2147483647)).toBe(true);
  });

  it("removes a selected item", () => {
    let cart = addItem(
      INITIAL_CART_STATE,
      1,
      availableItem
    );

    cart = addItem(cart, 1, {
      ...availableItem,
      item_no: 5,
      name: "Latte",
    });

    const updatedCart = removeItem(cart, 3);

    expect(updatedCart.items).toHaveLength(1);
    expect(updatedCart.items[0].itemNo).toBe(5);
    expect(updatedCart.vendorId).toBe(1);
  });

  it("clears vendor ID when the last item is removed", () => {
    const cart = addItem(
      INITIAL_CART_STATE,
      1,
      availableItem
    );

    const updatedCart = removeItem(cart, 3);

    expect(updatedCart).toEqual(INITIAL_CART_STATE);
  });

  it("rejects items from another vendor", () => {
    const cart = addItem(
      INITIAL_CART_STATE,
      1,
      availableItem
    );

    const updatedCart = addItem(cart, 2, availableItem);

    expect(updatedCart).toBe(cart);
  });

  it("prevents quantity overflow", () => {
    let cart = addItem(
      INITIAL_CART_STATE,
      1,
      availableItem
    );

    cart = updateQuantity(cart, 3, 2147483647);

    expect(addItem(cart, 1, availableItem)).toBe(cart);
  });
});
