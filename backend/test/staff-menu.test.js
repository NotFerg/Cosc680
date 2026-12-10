import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { after, before, beforeEach, test } from "node:test";
import { createStaffOrderFixture } from "../test-support/staff-order-fixture.js";
import { validateOrderItems } from "../src/validators/orderValidation.js";

const auth = createStaffOrderFixture();
const seed = [
  { vendor_id: 1, item_no: 1, name: "Soup", description: "Miso", price_nzd: 8, is_available: true },
  { vendor_id: 1, item_no: 2, name: "Toastie", description: null, price_nzd: 10, is_available: false },
  { vendor_id: 2, item_no: 9, name: "Another vendor's dish", description: null, price_nzd: 9, is_available: true },
  { vendor_id: 3, item_no: 1, name: "Unpublished dish", description: "Draft", price_nzd: 4, is_available: false },
];

let rows;
let calls;
let database;
let api;
let base;

function menuItem({ vendor_id, ...item }) { return item; }

async function handleSupabase(req, res) {
  const url = new URL(req.url, "http://localhost");
  const path = url.pathname;
  if (!path.startsWith("/rest/v1/rpc/") &&
      !["/rest/v1/menu_items", "/rest/v1/vendors"].includes(path)) {
    return auth.handleSupabase(req, res);
  }
  const token = req.headers.authorization;
  const send = (status, body) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
  };
  const vendorId = Number(url.searchParams.get(path.endsWith("/vendors") ? "id" : "vendor_id")?.slice(3));
  calls.push({ path, token, vendorId, query: url.searchParams });
  if (path.endsWith("/vendors")) {
    return send(200, vendorId === 1 ? [{ id: 1, name: "Published", cuisine: "Mixed", description: "" }] : []);
  }
  if (path.endsWith("/menu_items")) {
    if (token === "Bearer read-error") return send(403, { code: "42501" });
    const rowSet = rows.filter(row => row.vendor_id === vendorId &&
      row.item_no > Number(url.searchParams.get("item_no")?.slice(3) ?? 0));
    if (url.searchParams.has("limit")) {
      res.setHeader("content-range", `0-0/${rowSet.length}`);
      return send(200, rowSet.slice(0, 1).map(menuItem));
    }
    return send(200, rowSet.map(menuItem));
  }

  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const input = JSON.parse(Buffer.concat(chunks).toString());
  calls.at(-1).input = input;
  if (token === "Bearer lost-save") {
    res.destroy();
    return;
  }
  if (token === "Bearer assignment-revoked") return send(403, { code: "PT403" });
  if (token === "Bearer exhausted") return send(409, { code: "PT409" });
  if (path.endsWith("/create_staff_menu_item")) {
    const item = {
      vendor_id: input.p_vendor_id, item_no: 3, name: input.p_name,
      description: input.p_description, price_nzd: Number(input.p_price_nzd), is_available: true,
    };
    rows.push(item);
    return send(200, menuItem(item));
  }
  const item = rows.find(row => row.vendor_id === input.p_vendor_id && row.item_no === input.p_item_no);
  if (!item) return send(404, { code: "PT404" });
  Object.assign(item, input.p_changes);
  item.price_nzd = Number(item.price_nzd);
  return send(200, menuItem(item));
}

before(async () => {
  database = createServer(handleSupabase).listen(0, "127.0.0.1");
  await once(database, "listening");
  process.env.SUPABASE_URL = `http://127.0.0.1:${database.address().port}`;
  process.env.SUPABASE_PUBLISHABLE_KEY = "test-publishable-key";
  const { default: app } = await import("../src/app.js");
  api = app.listen(0, "127.0.0.1");
  await once(api, "listening");
  base = `http://127.0.0.1:${api.address().port}/api/vendors`;
});

beforeEach(() => {
  rows = structuredClone(seed);
  calls = [];
});

after(async () => {
  for (const server of [api, database]) {
    if (server) await new Promise(resolve => server.close(resolve));
  }
});

function menu(path, { method = "GET", token = "employee", body } = {}) {
  return fetch(`${base}/${path}`, {
    method,
    headers: { ...(token && { Authorization: `Bearer ${token}` }), "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

test("loads every page of the assigned staff menu and includes unpublished vendors", async () => {
  const published = await menu("1/staff-menu");
  assert.equal(published.status, 200);
  assert.match(published.headers.get("cache-control"), /private, no-store/);
  assert.deepEqual(await published.json(), rows.slice(0, 2).map(menuItem));
  assert.deepEqual(calls.map(call => call.query.get("item_no")), ["gt.0", "gt.1"]);
  assert(calls.every(call => call.token === "Bearer employee" && call.vendorId === 1));
  assert.deepEqual(await (await menu("3/staff-menu")).json(), [menuItem(rows[3])]);
  rows = rows.filter(row => row.vendor_id !== 3);
  assert.deepEqual(await (await menu("3/staff-menu")).json(), []);
  const error = await menu("1/staff-menu", { token: "read-error" });
  assert.equal(error.status, 503);
  assert.deepEqual(await error.json(), { message: "Could not load the menu" });
});

test("requires vendor assignment for reads and all writes", async () => {
  for (const method of ["GET", "POST", "PATCH"]) {
    for (const [vendorId, token, status] of [[1, null, 401], [1, "expired", 401], [1, "customer", 403], [2, "employee", 403]]) {
      const path = `${vendorId}/staff-menu${method === "PATCH" ? "/1" : ""}`;
      const body = method === "GET" ? undefined : { name: "Valid", price_nzd: "1.20" };
      assert.equal((await menu(path, { method, token, body })).status, status);
    }
  }
  assert.equal(calls.length, 0);
});

test("creates a valid item with the caller token and returns the persisted data", async () => {
  const response = await menu("1/staff-menu", { method: "POST", body: { name: "  Rice  ", price_nzd: "1.20" } });
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { item_no: 3, name: "Rice", description: null, price_nzd: 1.2, is_available: true });
  assert.deepEqual(calls[0].input, { p_vendor_id: 1, p_name: "Rice", p_price_nzd: "1.20", p_description: null });
  assert.equal(calls[0].token, "Bearer employee");
});

test("rejects invalid names, decimal prices, immutable fields, item numbers and booleans before writing", async () => {
  for (const price of ["-1", "1.001", "1e1", "NaN", "Infinity", "21474836.48", 1, null]) {
    assert.equal((await menu("1/staff-menu", { method: "POST", body: { name: "Rice", price_nzd: price } })).status, 400);
  }
  for (const body of [{ name: "  \t", price_nzd: "1" }, { name: "Rice" },
    { name: "Rice", price_nzd: "1", category: "Extras" }, { name: "Rice\0", price_nzd: "1" }]) {
    assert.equal((await menu("1/staff-menu", { method: "POST", body })).status, 400);
  }
  for (const body of [{}, { name: null }, { vendor_id: 2 }, { is_available: "false" }, { description: 1 }]) {
    assert.equal((await menu("1/staff-menu/1", { method: "PATCH", body })).status, 400);
  }
  assert.equal((await menu("1/staff-menu/2147483648", { method: "PATCH", body: { is_available: false } })).status, 400);
  assert.equal(calls.length, 0);
});

test("patches only supplied fields and refuses an item number belonging only to another vendor", async () => {
  const path = "1/staff-menu/1";
  const updated = await menu(path, { method: "PATCH", body: { price_nzd: "11.19", description: null } });
  assert.equal(updated.status, 200);
  assert.deepEqual(calls[0].input, { p_vendor_id: 1, p_item_no: 1, p_changes: { price_nzd: "11.19", description: null } });
  assert.deepEqual(await updated.json(), { item_no: 1, name: "Soup", description: null, price_nzd: 11.19, is_available: true });
  assert.equal((await menu("1/staff-menu/9", { method: "PATCH", body: { name: "Changed" } })).status, 404);
  assert.equal(rows[2].name, seed[2].name);
});

test("preserves public menu visibility and checkout rules when availability changes", async () => {
  for (const is_available of [false, true]) {
    const response = await menu("1/staff-menu/1", { method: "PATCH", body: { is_available } });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).is_available, is_available);
    const publicItems = await (await menu("1/menu", { token: null })).json();
    const item = publicItems.find(row => row.item_no === 1);
    assert.equal(item.is_available, is_available);
    const checkout = () => validateOrderItems({ vendorId: 1, items: [{ itemNo: 1, quantity: 1 }] }, [{ ...item, vendor_id: 1 }]);
    if (is_available) assert.doesNotThrow(checkout);
    else assert.throws(checkout, /Menu item is unavailable/);
  }
});

test("handles revoked access, exhaustion and a lost write response without retrying", async () => {
  const body = { name: "Rice", price_nzd: "1" };
  for (const [token, status] of [["assignment-revoked", 403], ["exhausted", 409], ["lost-save", 503]]) {
    calls.length = 0;
    const response = await menu("1/staff-menu", { method: "POST", body, token });
    assert.equal(response.status, status);
    assert.equal(calls.length, 1);
  }
  assert.deepEqual(rows, seed);
});
