import { describe, expect, it } from "vitest";

import {
  priceToCents,
  calculateItemSubtotal,
  calculateOrderTotal,
  formatPrice,
} from "./orderPricing.js";

const shortBlack = {
  itemNo: 3,
  name: "Short Black",
  priceNzd: 4.2,
  quantity: 3,
};

const longBlack = {
  itemNo: 4,
  name: "Long Black",
  priceNzd: 5.2,
  quantity: 2,
};

describe("Order pricing", () => {
  it("converts NZD prices to integer cents", () => {
    expect(priceToCents(4.2)).toBe(420);
    expect(priceToCents(5.2)).toBe(520);
    expect(priceToCents(8.5)).toBe(850);
    expect(priceToCents(0)).toBe(0);
  });

  it("avoids floating-point calculation errors", () => {
    const items = [
      { priceNzd: 0.1, quantity: 1 },
      { priceNzd: 0.2, quantity: 1 },
    ];

    expect(calculateOrderTotal(items)).toBe(30);
  });

  it("calculates item subtotals correctly", () => {
    expect(calculateItemSubtotal(shortBlack)).toBe(1260);
    expect(calculateItemSubtotal(longBlack)).toBe(1040);
  });

  it("calculates the correct order total", () => {
    expect(
      calculateOrderTotal([shortBlack, longBlack])
    ).toBe(2300);
  });

  it("recalculates totals when quantities change", () => {
    const updatedItem = {
      ...shortBlack,
      quantity: 4,
    };

    expect(
      calculateOrderTotal([updatedItem, longBlack])
    ).toBe(2720);
  });

  it("recalculates totals when items are removed", () => {
    expect(calculateOrderTotal([longBlack])).toBe(1040);
    expect(calculateOrderTotal([])).toBe(0);
  });

  it("rejects invalid item prices", () => {
    const invalidPrices = [
      -1,
      4.255,
      NaN,
      Infinity,
      "4.20",
      null,
      undefined,
    ];

    for (const price of invalidPrices) {
      expect(() => priceToCents(price)).toThrow();
    }
  });

  it("rejects invalid item quantities", () => {
    const invalidQuantities = [0, -1, 1.5, "3"];

    for (const quantity of invalidQuantities) {
      expect(() =>
        calculateItemSubtotal({
          ...shortBlack,
          quantity,
        })
      ).toThrow();
    }
  });

  it("rejects unsafe subtotal and total calculations", () => {
    const expensiveItem = {
      priceNzd: 1000000000,
      quantity: 2147483647,
    };

    expect(() =>
      calculateItemSubtotal(expensiveItem)
    ).toThrow();

    const largeItem = {
      priceNzd: 30000,
      quantity: 2147483647,
    };

    expect(() =>
      calculateOrderTotal([largeItem, largeItem])
    ).toThrow();
  });

  it("formats prices using NZD currency formatting", () => {
    expect(formatPrice(2300)).toBe("$23.00");
    expect(formatPrice(1260)).toBe("$12.60");
    expect(formatPrice(30)).toBe("$0.30");
    expect(formatPrice(0)).toBe("$0.00");
  });
});
