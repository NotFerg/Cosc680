import assert from "node:assert/strict";
import { once } from "node:events";
import { after, before, mock, test } from "node:test";

const origin = "https://vendor-detail-fixtures.example.test";
const key = `header.${Buffer.from(JSON.stringify({ role: "anon" })).toString("base64url")}.fixture`;
const fetchHttp = globalThis.fetch;
const vendor = { id: 101, name: "Central Truck", cuisine: "Pizza", description: "Fixture vendor" };
const oldTimestamp = "2026-11-24T12:00:00Z";
const currentTimestamp = "2026-12-06T12:00:00+00:00";
const row = (minutes, updated_at = currentTimestamp) => ({ vendor_id: vendor.id, minutes, updated_at });
const optionalTimeoutMs = 100;

let server;
let upstream;
let calls;

before(async () => {
  process.env.SUPABASE_URL = origin;
  process.env.SUPABASE_PUBLISHABLE_KEY = key;
  mock.method(globalThis, "fetch", async (input, options) => {
    const url = new URL(input);
    assert.equal(url.origin, origin);
    assert.equal(options.method, "GET");
    calls.push({ url, headers: new Headers(options.headers) });
    return upstream(url.pathname.split("/").at(-1), url, options.signal);
  });

  const { default: express } = await import("express");
  const { default: app } = await import("../src/app.js");
  const { createMenuRouter } = await import("../src/menu.routes.js");
  const { createVendorDetailReader } = await import("../src/services/vendor.service.js");
  const fixtureApp = express();
  fixtureApp.use("/fixture/vendors", createMenuRouter({
    readVendorDetail: createVendorDetailReader({
      // This criterion deliberately applies only to the known test timestamp.
      isWaitEstimateCurrent: ({ updatedAt }) => updatedAt === Date.parse(currentTimestamp),
      timeoutMs: optionalTimeoutMs,
    }),
  }));
  fixtureApp.use(app);
  server = fixtureApp.listen(0, "127.0.0.1");
  await once(server, "listening");
});

after(async () => {
  if (server) {
    server.close();
    await once(server, "close");
  }
  mock.restoreAll();
});

function request(path, { vendors = [vendor], status = "open", estimate, headers } = {}) {
  calls = [];
  upstream = (table, url, signal) => {
    switch (table) {
      case "vendors":
        assert.equal(url.searchParams.get("is_published"), "eq.true");
        return vendors instanceof Response ? vendors : Response.json(vendors);
      case "vendor_status":
        assert.equal(url.searchParams.get("vendor_id"), "eq.101");
        return status instanceof Response ? status : Response.json(status ? [{ status }] : []);
      case "vendor_locations":
        assert.equal(url.searchParams.get("vendor_id"), "eq.101");
        assert.equal(url.searchParams.get("select"), "location_label");
        return Response.json([{ location_label: "328 Tuam St" }]);
      case "vendor_business_hours":
        assert.equal(url.searchParams.get("vendor_id"), "eq.101");
        return Response.json([]);
      case "wait_estimates":
        assert.equal(url.searchParams.get("vendor_id"), "eq.101");
        assert.equal(url.searchParams.get("select"), "vendor_id,minutes,updated_at");
        if (typeof estimate === "function") return estimate(signal);
        return estimate instanceof Response ? estimate : Response.json(estimate ? [estimate] : []);
      case "menu_items":
        return Response.json([{ item_no: 1, name: "Pizza" }]);
      default:
        throw new Error(`Unexpected fixture table: ${table}`);
    }
  };
  return fetchHttp(`http://127.0.0.1:${server.address().port}${path}`, { headers });
}

function tablesRead() {
  return calls.map(({ url }) => url.pathname.split("/").at(-1));
}

test("the public backend reads location and wait estimates with its anon key even for a signed-in caller", async () => {
  const response = await request("/api/vendors/101", {
    estimate: row(12),
    headers: { Authorization: "Bearer incoming-user-token" },
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), { ...vendor, operatingHours: null, status: "open", estimatedWaitMinutes: 12, location_label: "328 Tuam St" });
  assert.deepEqual(tablesRead(), ["vendors", "vendor_status", "vendor_locations", "wait_estimates", "vendor_business_hours"]);
  for (const { headers } of calls) {
    assert.equal(headers.get("apikey"), key);
    const token = headers.get("authorization").replace(/^Bearer /, "");
    assert.equal(token, key);
    assert.equal(JSON.parse(Buffer.from(token.split(".")[1], "base64url")).role, "anon");
  }
});

test("missing or unpublished vendors return an uncached 404 before reading any related data", async () => {
  for (const suffix of ["", "/menu"]) {
    const response = await request(`/fixture/vendors/101${suffix}`, { vendors: [], estimate: row(12) });
    assert.equal(response.status, 404);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(await response.json(), { message: "Vendor profile is missing" });
    assert.deepEqual(tablesRead(), ["vendors"]);
  }
});

test("temporary vendor lookup failure is an uncached safe 500 rather than a 404", async () => {
  const response = await request("/api/vendors/101", {
    vendors: Response.json({ code: "XX000", message: "Internal fixture error" }, { status: 500 }),
  });
  assert.equal(response.status, 500);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), { message: "Could not load the vendor information" });
  assert.deepEqual(tablesRead(), ["vendors"]);
});

for (const status of ["open", "closed", "sold_out", "unknown", null]) {
  test(`detail normalises operating status ${status} without altering the menu access rule`, async () => {
    const detail = await request("/api/vendors/101", { status });
    assert.equal(detail.status, 200);
    assert.equal((await detail.json()).status, status === "unknown" ? null : status);

    const menu = await request("/api/vendors/101/menu");
    assert.equal(menu.status, 200);
    assert.equal(menu.headers.get("cache-control"), "no-store");
    assert.deepEqual(await menu.json(), [{ item_no: 1, name: "Pizza" }]);
    assert.deepEqual(tablesRead(), ["vendors", "menu_items"]);
  });
}

test("a status lookup failure leaves the published detail and an eligible estimate usable", async () => {
  const response = await request("/fixture/vendors/101", {
    status: Response.json({ code: "42501" }, { status: 403 }),
    estimate: row(12),
  });
  assert.deepEqual(await response.json(), { ...vendor, operatingHours: null, status: null, estimatedWaitMinutes: 12, location_label: "328 Tuam St" });
});

const estimates = [
  ["current", row(12), 12],
  ["zero", row(0), 0],
  ["missing", null, null],
  ["negative", row(-1), null],
  ["fractional", row(1.5), null],
  ["wrong type", row("0"), null],
  ["wrong vendor", { ...row(0), vendor_id: 102 }, null],
  ["invalid timestamp", row(2, "not-a-date"), null],
  ["timestamp without time zone", row(2, "2026-12-06T12:00:00"), null],
  ["outside fixture freshness contract", row(12, oldTimestamp), null],
  ["permission failure", () => Response.json({ code: "42501" }, { status: 403 }), null],
  ["network failure", () => { throw new TypeError("network unavailable"); }, null],
  ["malformed upstream response", () => new Response("invalid JSON"), null],
  ["timeout", (signal) => {
    assert.ok(signal instanceof AbortSignal);
    return new Promise((_, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    });
  }, null],
];

for (const [scenario, estimate, expected] of estimates) {
  test(`the opt-in fixture reader handles ${scenario} estimates independently`, async () => {
    const response = await request("/fixture/vendors/101", { estimate });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ...vendor, operatingHours: null, status: "open", estimatedWaitMinutes: expected, location_label: "328 Tuam St" });
    assert.ok(tablesRead().includes("wait_estimates"));
  });
}
