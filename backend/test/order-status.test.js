import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import { createOrderStatusFixture } from "../test-support/order-status-fixture.js";

const fixture = createOrderStatusFixture();
let supabase;
let api;
let origin;

before(async () => {
  supabase = createServer(fixture.handleSupabase).listen(0, "127.0.0.1");
  await once(supabase, "listening");
  process.env.SUPABASE_URL = "http://127.0.0.1:" + supabase.address().port;
  process.env.SUPABASE_PUBLISHABLE_KEY = "test-publishable-key";
  const { default: app } = await import("../src/app.js");
  api = app.listen(0, "127.0.0.1");
  await once(api, "listening");
  origin = "http://127.0.0.1:" + api.address().port;
});

after(async () => {
  for (const server of [api, supabase]) {
    if (server) await new Promise(resolve => server.close(resolve));
  }
});

function request(path, token, method = "GET", body) {
  return fetch(origin + "/api" + path, {
    method,
    headers: {
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}

function expectedReceipt(orderId, status, times = {}) {
  return {
    orderId,
    status,
    vendorName: "Fixture Food Truck",
    pickupAddress: "328 Tuam St",
    estimatedPickupAt: "2026-12-12T04:25:00Z",
    totalCents: 1502, // Two servings at $7.51 each.
    timestamps: {
      received: "2026-12-12T04:15:00Z",
      preparing: null,
      ready_for_pickup: null,
      collected: null,
      ...times,
    },
  };
}

async function createOrder() {
  const response = await request("/orders", "customer-a", "POST", {
    vendorId: 1, items: [{ itemNo: 4, quantity: 2 }],
  });
  assert.equal(response.status, 201);
  const order = await response.json();
  assert.equal(order.status, "received");
  assert.match(order.orderId, /^[0-9a-f-]{36}$/);
  return order.orderId;
}

test("one pickup order advances through the staff workflow and every customer refresh reads the saved state", async () => {
  const id = await createOrder();
  const orderPath = "/orders/" + id;
  const staffPath = "/vendors/1/orders";
  const writePath = staffPath + "/" + id + "/status";
  const queue = await request(staffPath, "employee");
  assert.equal(queue.status, 200);
  assert.equal((await queue.json()).find(order => order.id === id)?.status, "received");

  const times = {};
  for (const [status, time] of [
    ["received", "2026-12-12T04:15:00Z"],
    ["preparing", "2026-12-12T04:17:00Z"],
    ["ready_for_pickup", "2026-12-12T04:24:00Z"],
    ["collected", "2026-12-12T04:28:00Z"],
  ]) {
    if (status !== "received") {
      const update = await request(writePath, "employee", "PATCH", { status });
      assert.equal(update.status, 200);
      assert.deepEqual(await update.json(), { id, status });
    }
    const read = await request(orderPath, "customer-a");
    assert.equal(read.status, 200);
    assert.equal(read.headers.get("cache-control"), "private, no-store");
    times[status] = time;
    assert.deepEqual(await read.json(), expectedReceipt(id, status, times));
  }
  assert.deepEqual(fixture.pickupReads.at(-1), {
    order: "eq." + id,
    customer: "eq.00000000-0000-4000-8000-000000000021",
    select: "id,status,vendor_name,pickup_address,estimated_pickup_at,created_at,preparing_at,ready_at,collected_at,order_items(quantity,unit_price_nzd)",
  });
  const active = await request(staffPath, "employee");
  assert.equal(active.status, 200);
  assert.equal((await active.json()).some(order => order.id === id), false);
  const history = await request(staffPath + "?list=completed", "employee");
  assert.equal(history.status, 200);
  assert.equal((await history.json()).find(order => order.id === id)?.status, "collected");
});

test("customers cannot read another customer's order or change any order status", async () => {
  const id = await createOrder();
  const orderPath = "/orders/" + id;
  const staffPath = "/vendors/1/orders/" + id + "/status";
  for (const [token, status] of [[null, 401], ["expired", 401], ["employee", 403]]) {
    const count = fixture.pickupReads.length;
    const response = await request(orderPath, token);
    assert.equal(response.status, status);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    assert.equal(fixture.pickupReads.length, count);
  }
  for (const [path, token] of [
    [orderPath, "customer-b"],
    ["/orders/00000000-0000-4000-8000-000000000000", "customer-a"],
    ["/orders/not-a-uuid", "customer-a"],
  ]) {
    const result = await request(path, token);
    assert.equal(result.status, 404);
    assert.deepEqual(await result.json(), { message: "We couldn't find that order." });
  }
  assert.equal((await request("/vendors/2/orders", "employee")).status, 403);
  assert.equal((await request(staffPath, "customer-a", "PATCH", { status: "preparing" })).status, 403);
  assert.equal((await request("/vendors/2/orders/" + id + "/status", "employee", "PATCH", { status: "preparing" })).status, 403);
  assert.equal((await request(staffPath, "employee", "PATCH", { status: "collected" })).status, 409);
  assert.deepEqual(await (await request(orderPath, "customer-a")).json(), expectedReceipt(id, "received"));
});

test("a failed pickup lookup returns a safe, uncacheable error without order data", async () => {
  const id = await createOrder();
  fixture.setPickupReadFailure(true);
  try {
    const response = await request("/orders/" + id, "customer-a");
    assert.equal(response.status, 503);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    assert.deepEqual(await response.json(), { message: "We couldn't load the order status. Please try again." });
  } finally {
    fixture.setPickupReadFailure(false);
  }
});

test("customers see only their own order history, newest first", async () => {
  const id = await createOrder();

  const response = await request("/orders", "customer-a");
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  const { orders } = await response.json();
  assert.ok(orders.length >= 1);
  assert.deepEqual(orders.find(order => order.orderId === id), {
    orderId: id,
    status: "received",
    vendorName: "Fixture Food Truck",
    createdAt: "2026-12-12T04:15:00Z",
  });
  const listRead = fixture.pickupReads.at(-1);
  assert.equal(listRead.order, null);
  assert.equal(listRead.customer, "eq.00000000-0000-4000-8000-000000000021");

  const other = await request("/orders", "customer-b");
  assert.equal(other.status, 200);
  assert.deepEqual(await other.json(), { orders: [] });

  assert.equal((await request("/orders")).status, 401);
  assert.equal((await request("/orders", "employee")).status, 403);
});

test("a failed order history lookup returns a safe, uncacheable error", async () => {
  fixture.setPickupReadFailure(true);
  try {
    const response = await request("/orders", "customer-a");
    assert.equal(response.status, 503);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    assert.deepEqual(await response.json(), { message: "We couldn't load your orders. Please try again." });
  } finally {
    fixture.setPickupReadFailure(false);
  }
});
