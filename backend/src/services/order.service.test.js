import { test } from "node:test";
import assert from "node:assert/strict";

import {
  createOrderService,
} from "./order.service.js";

import {
  OrderValidationError,
} from "../validators/orderValidation.js";

function createDependencies() {
  return {
    getVendor: async () => ({
      id: 1,
      name: "Test Vendor",
      is_published: true,
    }),

    getVendorStatus: async () => ({
      status: "open",
    }),

    getMenuItems: async () => [
      {
        vendor_id: 1,
        item_no: 1,
        name: "Test Item",
        price_nzd: 8.50,
        is_available: true,
      },
    ],

    persistOrder: async () => ({
      orderId: "test-order-1",
      status: "received",
    }),
  };
}

function createValidRequest() {
  return {
    vendorId: 1,
    items: [
      {
        itemNo: 1,
        quantity: 2,
      },
    ],
  };
}

// UT07
test("persists a valid pickup order", async () => {
  const dependencies = createDependencies();

  let persistedData;

  dependencies.persistOrder = async (data) => {
    persistedData = data;

    return {
      orderId: "test-order-1",
      status: "received",
    };
  };

  const submitOrder =
    createOrderService(dependencies);

  const result = await submitOrder(
    createValidRequest(),
    "profile-1",
  );

  assert.deepEqual(persistedData, {
    customerId: "profile-1",
    vendorId: 1,
    items: [
      {
        itemNo: 1,
        quantity: 2,
        unitPriceCents: 850,
      },
    ],
  });

  assert.equal(result.orderId, "test-order-1");
  assert.equal(result.status, "received");
});

// UT08
test("does not persist an order when validation fails", async () => {
  const dependencies = createDependencies();

  let persistCalled = false;

  dependencies.getVendorStatus = async () => ({
    status: "closed",
  });

  dependencies.persistOrder = async () => {
    persistCalled = true;
  };

  const submitOrder =
    createOrderService(dependencies);

  await assert.rejects(
    () => submitOrder(
      createValidRequest(),
      "profile-1",
    ),
    OrderValidationError,
  );

  assert.equal(persistCalled, false);
});

// UT09
test("uses trusted customer identity and menu prices", async () => {
  const dependencies = createDependencies();

  let persistedData;

  dependencies.persistOrder = async (data) => {
    persistedData = data;

    return {
      orderId: "test-order-1",
    };
  };

  const request = createValidRequest();

  request.customerId = "fake-customer";
  request.totalPrice = 0.01;
  request.items[0].unitPrice = 0.01;

  const submitOrder =
    createOrderService(dependencies);

  await submitOrder(request, "profile-1");

  assert.equal(
    persistedData.customerId,
    "profile-1",
  );

  assert.equal(
    persistedData.items[0].unitPriceCents,
    850,
  );

  assert.equal(
    persistedData.vendorId,
    1,
  );
});

// UT10
test("propagates database persistence failures", async () => {
  const dependencies = createDependencies();

  dependencies.persistOrder = async () => {
    throw new Error("Database write failed");
  };

  const submitOrder =
    createOrderService(dependencies);

  await assert.rejects(
    () => submitOrder(
      createValidRequest(),
      "profile-1",
    ),
    /Database write failed/,
  );
});
