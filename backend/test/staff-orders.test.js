import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import { createStaffOrderFixture } from "../test-support/staff-order-fixture.js";

const vendors = { assigned: 1, other: 2, empty: 3 };
const { handleSupabase, requests, orders: fixtureOrders } = createStaffOrderFixture();
let database;
let api;
let endpoint;

before(async () => {
  database = createServer(handleSupabase).listen(0, "127.0.0.1");
  await once(database, "listening");
  process.env.SUPABASE_URL = "http://127.0.0.1:" + database.address().port;
  process.env.SUPABASE_PUBLISHABLE_KEY = "test-publishable-key";
  const { default: app } = await import("../src/app.js");
  api = app.listen(0, "127.0.0.1");
  await once(api, "listening");
  endpoint = "http://127.0.0.1:" + api.address().port + "/api/vendors/";
});

after(async () => {
  for (const server of [api, database]) {
    if (server) await new Promise(resolve => server.close(resolve));
  }
});

function getOrders(vendor, token, query = "") {
  return fetch(endpoint + vendor + "/orders" + query, {
    headers: token ? { Authorization: "Bearer " + token } : {},
  });
}

test("an assigned operator receives only active orders for their vendor, oldest first", async () => {
  const start = requests.length;
  const res = await getOrders(vendors.assigned, "employee");
  assert.equal(res.status, 200);
  assert.match(res.headers.get("cache-control"), /no-store/);
  const orders = await res.json();
  assert.deepEqual(orders.map(order => order.id), ["new", "cooking", "ready"]);
  assert.deepEqual(orders[0], {
    id: "new", reference: "order-002", status: "received", receivedAt: "2026-11-30T00:30:00Z",
    items: [{ id: 4, name: "Test soup", quantity: 2, unitPriceCents: 751 }],
    totalCents: 1502, currency: "NZD",
  });
  assert.equal(orders[1].items[0].unitPriceCents, null);
  assert.equal(orders[1].totalCents, null);
  assert.equal(orders[2].totalCents, null);
  const calls = requests.slice(start);
  assert.ok(calls.every(call => call.token === "Bearer employee"));
  const queueReads = calls.filter(call => call.url.pathname === "/rest/v1/staff_order_queue");
  assert.equal(queueReads.length, 2);
  for (const { url } of queueReads) {
    assert.equal(url.searchParams.get("select"), "id,reference,status,created_at,order_items");
    assert.equal(url.searchParams.get("order"), "created_at.asc,id.asc");
    assert.equal(url.searchParams.get("vendor_id"), "eq.1");
  }
});

test("collected orders keep their details and distinct IDs across pages when references repeat", async t => {
  const oldId = "00000000-0000-4000-8000-000000000011";
  const oldTieId = "00000000-0000-4000-8000-000000000012";
  const older = { reference: "order-001", vendor_id: vendors.assigned, status: "collected", created_at: "2026-11-29T00:00:00Z" };
  const originalLength = fixtureOrders.length;
  fixtureOrders.push({ ...older, id: oldId }, { ...older, id: oldTieId, reference: "order-002" },
    { ...older, id: "other-done", vendor_id: vendors.other });
  t.after(() => { fixtureOrders.length = originalLength; });
  const start = requests.length;
  const response = await getOrders(vendors.assigned, "employee", "?list=completed");
  assert.equal(response.status, 200);
  const orders = await response.json();
  assert.deepEqual(orders.map(row => row.id), ["done", oldTieId, oldId]);
  assert.deepEqual(orders.map(row => row.reference), ["order-001", "order-002", "order-001"]);
  assert.ok(orders.every(row => row.status === "collected"));
  assert.deepEqual(orders[0].items, [{ id: 4, name: "Test soup", quantity: 2, unitPriceCents: 751 }]);
  const queueReads = requests.slice(start).filter(call => call.url.pathname.endsWith("/staff_order_queue"));
  assert.equal(queueReads.length, 2);
  assert.ok(queueReads.every(call => call.url.searchParams.get("order") === "created_at.desc,id.desc"));
});

test("dashboard bounds history by Auckland midnight across both daylight saving changes", async t => {
  const length = fixtureOrders.length;
  t.after(() => { fixtureOrders.length = length; });
  for (const [date, start, end] of [
    ["2026-04-05", "2026-04-04T11:00:00Z", "2026-04-05T12:00:00Z"],
    ["2026-09-27", "2026-09-26T12:00:00Z", "2026-09-27T11:00:00Z"],
  ]) {
    const times = [Date.parse(start) - 1, Date.parse(start), Date.parse(end) - 1, Date.parse(end)];
    times.forEach((time, i) => fixtureOrders.push({
      ...fixtureOrders[0], id: date + i, created_at: new Date(time).toISOString(),
    }));
    const response = await getOrders(1, "employee", "?list=dashboard&history=1&date=" + date);
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).map(row => row.id), [date + 1, date + 2]);
  }
  assert.equal((await getOrders(1, "employee", "?list=dashboard&date=2026-02-30")).status, 400);
});

test("dashboard returns the customer details linked to the selected order", async t => {
  const order = fixtureOrders.find(row => row.id === "new");
  const contact = { customer_name: "Test Customer", customer_email: "test@example.com", customer_phone: "0210000000" };
  Object.assign(order, contact);
  t.after(() => Object.keys(contact).forEach(key => delete order[key]));
  const response = await getOrders(vendors.assigned, "employee", "?list=dashboard");
  const row = (await response.json()).find(row => row.id === order.id);
  assert.equal(row.customerName, contact.customer_name);
  assert.equal(row.customerEmail, contact.customer_email);
  assert.equal(row.customerPhone, contact.customer_phone);
});

test("the dashboard combines all statuses for one truck and keeps unknown collection times explicit", async t => {
  const done = fixtureOrders.find(order => order.id === "done");
  const read = async () => {
    const response = await getOrders(vendors.assigned, "employee", "?list=dashboard");
    assert.equal(response.status, 200);
    return response.json();
  };
  const rows = await read();
  assert.deepEqual(rows.map(row => row.id), ["new", "cooking", "ready"]);
  t.after(() => { delete done.collected_at; });
  done.collected_at = new Date().toISOString();
  const recent = await read();
  assert.equal(recent.find(row => row.id === done.id).collectedAt, done.collected_at);
  delete done.collected_at;
  const history = await getOrders(vendors.assigned, "employee", "?list=dashboard&history=1");
  assert.ok((await history.json()).some(row => row.id === done.id));
  assert.equal((await getOrders(vendors.other, "employee", "?list=dashboard")).status, 403);
  assert.equal((await getOrders(vendors.assigned, "customer", "?list=dashboard")).status, 403);
});

test("the dashboard still serves the queue before collection tracking is installed", async t => {
  const legacy = createStaffOrderFixture({ collectionTracking: false });
  database.removeListener("request", handleSupabase);
  database.on("request", legacy.handleSupabase);
  t.after(() => {
    database.removeListener("request", legacy.handleSupabase);
    database.on("request", handleSupabase);
  });
  const response = await getOrders(vendors.assigned, "employee", "?list=dashboard");
  assert.equal(response.status, 200);
  const orders = await response.json();
  assert.deepEqual(orders.map(row => row.id), ["done", "new", "cooking", "ready"]);
  assert.equal(orders[0].collectedAt, null);
  assert.ok(legacy.requests.some(call => call.url.searchParams.get("select")?.includes("collected_at")));
});

test("an assigned vendor with no orders receives an empty active or completed list", async () => {
  for (const query of ["?list=active", "?list=completed", "?list=dashboard"]) {
    const res = await getOrders(vendors.empty, "employee", query);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), []);
  }
});

test("unsupported or repeated list selectors are rejected", async () => {
  for (const query of ["?list=all", "?list=", "?list=active&list=completed"]) {
    const res = await getOrders(vendors.assigned, "employee", query);
    assert.equal(res.status, 400);
  }
});

test("completed order access requires both authentication and this vendor assignment", async () => {
  for (const [vendor, token, status] of [[vendors.assigned, null, 401], [vendors.other, "employee", 403], [vendors.assigned, "customer", 403]]) {
    const start = requests.length;
    const res = await getOrders(vendor, token, "?list=completed");
    assert.equal(res.status, status);
    assert.deepEqual(Object.keys(await res.json()), ["message"]);
    assert.ok(!requests.slice(start).some(call => call.url.pathname.endsWith("/staff_order_queue")));
  }
});

test("no session or an expired token is rejected before data access", async () => {
  for (const token of [null, "expired"]) {
    const start = requests.length;
    const res = await getOrders(vendors.assigned, token);
    assert.equal(res.status, 401);
    assert.deepEqual(Object.keys(await res.json()), ["message"]);
    assert.ok(requests.slice(start).every(call => call.url.pathname === "/auth/v1/user"));
  }
});

test("a different vendor or a customer is denied before any order lookup", async () => {
  for (const [vendor, token] of [[vendors.other, "employee"], [vendors.assigned, "customer"]]) {
    const start = requests.length;
    const res = await getOrders(vendor, token, "?profileId=ignored&role=operator");
    assert.equal(res.status, 403);
    assert.deepEqual(Object.keys(await res.json()), ["message"]);
    assert.ok(!requests.slice(start).some(call => call.url.pathname.endsWith("/staff_order_queue")));
  }
});

test("database permission/configuration failures do not look like an empty queue", async () => {
  for (const token of ["profile-error", "db-error", "order-error"]) {
    const res = await getOrders(vendors.assigned, token);
    assert.equal(res.status, 503);
    assert.deepEqual(Object.keys(await res.json()), ["message"]);
  }
});

test("an unavailable authentication service prevents any order or membership lookup", async () => {
  const start = requests.length;
  const res = await getOrders(vendors.assigned, "rate-limited");
  assert.equal(res.status, 503);
  assert.ok(requests.slice(start).every(call => call.url.pathname === "/auth/v1/user"));
});

test("the status endpoint enforces vendor scope and persists each legal step for subsequent reads", async t => {
  const orderId = "00000000-0000-4000-8000-000000000101";
  const otherId = "00000000-0000-4000-8000-000000000102";
  const newOrder = { status: "received", reference: "order-005", created_at: "2026-11-30T06:00:00Z" };
  const length = fixtureOrders.length;
  fixtureOrders.push({ ...newOrder, id: orderId, vendor_id: 1 }, { ...newOrder, id: otherId, vendor_id: 2 });
  t.after(() => { fixtureOrders.length = length; });
  const patch = (vendor, id, token, body) => fetch(endpoint + vendor + "/orders/" + id + "/status", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
    body: JSON.stringify(body),
  });
  for (const [vendor, id, token, status] of [
    [1, orderId, null, 401], [1, orderId, "expired", 401], [2, otherId, "employee", 403],
    [1, orderId, "customer", 403], [1, otherId, "employee", 403],
    [1, "00000000-0000-4000-8000-000000000099", "employee", 403],
    [1, "invalid", "employee", 400], [1, orderId, "order-error", 503],
  ]) {
    const res = await patch(vendor, id, token, { status: "preparing" });
    assert.equal(res.status, status);
    assert.deepEqual(Object.keys(await res.json()), ["message"]);
  }
  for (const body of [{}, { status: "pending" }, { status: "preparing", vendor_id: 2 }, { status: "collected", currentStatus: "ready_for_pickup" }]) {
    assert.equal((await patch(1, orderId, "employee", body)).status, 400);
  }
  const malformed = await fetch(endpoint + "1/orders/" + orderId + "/status", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: "Bearer employee" },
    body: "{",
  });
  assert.equal(malformed.status, 400);
  assert.deepEqual(Object.keys(await malformed.json()), ["message"]);
  const advance = status => patch(1, orderId, "employee", { status });
  const statuses = ["received", "preparing", "ready_for_pickup", "collected"];
  for (const [index, stored] of statuses.entries()) {
    const row = fixtureOrders.find(order => order.id === orderId);
    row.status = stored;
    for (const requested of statuses.filter(value => value !== statuses[index + 1])) {
      const rejected = await advance(requested);
      assert.equal(rejected.status, 409);
      assert.match((await rejected.json()).message, /cannot advance/i);
      assert.equal(row.status, stored);
    }
  }
  fixtureOrders.find(order => order.id === orderId).status = "received";
  assert.equal((await advance("collected")).status, 409);
  for (const status of ["preparing", "ready_for_pickup", "collected"]) {
    const response = await advance(status);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { id: orderId, status });
    assert.equal((await advance(status)).status, 409);
    const dashboard = await getOrders(1, "employee", "?list=dashboard&history=1");
    const saved = (await dashboard.json()).find(order => order.id === orderId);
    assert.equal(saved.status, status);
    assert.equal(saved.collectedAt, status === "collected" ? "2026-12-01T00:00:00Z" : null);
    for (const list of ["active", "completed"]) {
      const res = await getOrders(1, "employee", "?list=" + list);
      const row = (await res.json()).find(order => order.id === orderId);
      const visible = list === "completed" ? status === "collected" : status !== "collected";
      assert.equal(row?.status, visible ? status : undefined);
    }
  }
  assert.equal((await advance("preparing")).status, 409);
  assert.equal(fixtureOrders.find(row => row.id === otherId).status, "received");
});
