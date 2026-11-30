import { test } from "node:test";
import assert from "node:assert/strict";

import {
  validateOrder,
  OrderValidationError,
} from "./orderValidation.js";

function createValidOrder() {
  return {
    vendorId: 1,
    items: [
      { itemNo: 1, quantity: 2 },
      { itemNo: 2, quantity: 1 },
    ],
  };
}

function createDatabaseData() {
  return {
    vendor: {
      id: 1,
      is_published: true,
    },

    vendorStatus: {
      status: "open",
    },

    menuItems: [
      {
        vendor_id: 1,
        item_no: 1,
        price_nzd: 8.50,
        is_available: true,
      },
      {
        vendor_id: 1,
        item_no: 2,
        price_nzd: 6.00,
        is_available: true,
      },
    ],
  };
}

function expectValidationError(action, status) {
  assert.throws(action, (error) => {
    assert.ok(error instanceof OrderValidationError);
    assert.equal(error.status, status);
    return true;
  });
}

// UT01: Valid order
test("validates a valid order and calculates the total", () => {
  const result = validateOrder(
    createValidOrder(),
    createDatabaseData(),
  );

  assert.deepEqual(result, {
    vendorId: 1,
    items: [
      {
        itemNo: 1,
        quantity: 2,
        unitPriceCents: 850,
      },
      {
        itemNo: 2,
        quantity: 1,
        unitPriceCents: 600,
      },
    ],
    totalCents: 2300,
  });
});

// UT02: Empty order
test("rejects empty orders", () => {
  const order = createValidOrder();
  order.items = [];

  expectValidationError(
    () => validateOrder(order, createDatabaseData()),
    400,
  );
});

// UT03: Invalid quantities
for (const quantity of [0, -1, 1.5, "2", 2147483648]) {
  test(`rejects invalid quantity: ${JSON.stringify(quantity)}`, () => {
    const order = createValidOrder();
    order.items[0].quantity = quantity;

    expectValidationError(
      () => validateOrder(order, createDatabaseData()),
      400,
    );
  });
}

// UT04: Invalid menu item
test("rejects menu items that do not exist", () => {
  const order = createValidOrder();
  order.items[0].itemNo = 999;

  expectValidationError(
    () => validateOrder(order, createDatabaseData()),
    400,
  );
});

// UT05: Unavailable menu item
test("rejects unavailable menu items", () => {
  const data = createDatabaseData();
  data.menuItems[0].is_available = false;

  expectValidationError(
    () => validateOrder(createValidOrder(), data),
    409,
  );
});

// UT06: Wrong vendor
test("rejects menu items belonging to another vendor", () => {
  const data = createDatabaseData();
  data.menuItems[0].vendor_id = 2;

  expectValidationError(
    () => validateOrder(createValidOrder(), data),
    400,
  );
});

// UT07 and UT08: Vendor status
for (const status of ["closed", "sold_out"]) {
  test(`rejects orders when vendor is ${status}`, () => {
    const data = createDatabaseData();
    data.vendorStatus.status = status;

    expectValidationError(
      () => validateOrder(createValidOrder(), data),
      409,
    );
  });
}

// UT09: Price tampering
test("ignores client-supplied prices and totals", () => {
  const order = createValidOrder();

  order.totalPrice = 0.01;
  order.items[0].unitPrice = 0.01;
  order.items[1].unitPrice = 0.01;

  const result = validateOrder(
    order,
    createDatabaseData(),
  );

  assert.equal(result.items[0].unitPriceCents, 850);
  assert.equal(result.items[1].unitPriceCents, 600);
  assert.equal(result.totalCents, 2300);
});

// UT10: Invalid vendor
test("rejects non-existent vendors", () => {
  const data = createDatabaseData();
  data.vendor = null;

  expectValidationError(
    () => validateOrder(createValidOrder(), data),
    404,
  );
});

test("rejects unpublished vendors", () => {
  const data = createDatabaseData();
  data.vendor.is_published = false;

  expectValidationError(
    () => validateOrder(createValidOrder(), data),
    404,
  );
});

// UT11: Duplicate items
test("rejects duplicate menu items", () => {
  const order = createValidOrder();

  order.items.push({
    itemNo: 1,
    quantity: 1,
  });

  expectValidationError(
    () => validateOrder(order, createDatabaseData()),
    400,
  );
});

// UT12: Missing vendor status
test("rejects orders when vendor status is missing", () => {
  const data = createDatabaseData();
  data.vendorStatus = null;

  expectValidationError(
    () => validateOrder(createValidOrder(), data),
    409,
  );
});

// UT13: Invalid database price
for (const price of [-1, NaN, Infinity, 8.505, 21474836.48]) {
  test(`rejects invalid database price: ${price}`, () => {
    const data = createDatabaseData();
    data.menuItems[0].price_nzd = price;

    expectValidationError(
      () => validateOrder(createValidOrder(), data),
      500,
    );
  });
}
