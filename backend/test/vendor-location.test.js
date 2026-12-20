import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { after, before, test } from "node:test";
import { createVendorLocationFixture } from "../test-support/vendor-location-fixture.js";

const { handle, rpcCalls } = createVendorLocationFixture();
const fixture = createServer((req, res) => {
  handle(req, res).catch(() => res.writeHead(500).end());
});
const base = { name: "Central Taco Truck", cuisine: "Mexican", description: "Current", businessHours: [] };
let api;

before(async () => {
  fixture.listen(0, "127.0.0.1");
  await once(fixture, "listening");
  process.env.SUPABASE_URL = `http://127.0.0.1:${fixture.address().port}`;
  process.env.SUPABASE_PUBLISHABLE_KEY = "fixture";
  const { default: app } = await import("../src/app.js");
  api = app.listen(0, "127.0.0.1");
  await once(api, "listening");
});

after(async () => {
  await Promise.all([api, fixture].filter(server => server?.listening).map(server =>
    new Promise(resolve => server.close(resolve))));
});

function request(path, { actor, body } = {}) {
  return fetch(`http://127.0.0.1:${api.address().port}/api/vendors/${path}`, {
    method: body ? "PATCH" : "GET",
    headers: {
      ...(actor && { Authorization: `Bearer location-${actor}` }),
      ...(body && { "Content-Type": "application/json" }),
    },
    body: body && JSON.stringify(body),
  });
}

const operator = { actor: "operator" };
const patch = location => request("1/profile", { ...operator, body: { ...base, location } });

test("profile reads existing and missing locations and enforces operator vendor scope", async () => {
  for (const [actor, code] of [[undefined, 401], ["customer", 403], ["other", 403]]) {
    assert.equal((await request("1/profile", { actor })).status, code);
    assert.equal((await request("1/profile", { actor, body: base })).status, code);
  }
  assert.equal((await (await request("1/profile", operator)).json()).location, null);
  assert.equal((await (await request("3/profile", operator)).json()).location.label, "Staff only");
  assert.equal((await request("2/profile", operator)).status, 403);
  assert.equal((await (await request("2/profile", { actor: "other" })).json()).location.label, "Harbour");
});

test("rejects incomplete or invalid locations before RPC and leaves ordinary Profile saves on the old RPC", async () => {
  for (const location of [null, [], {}, { latitude: 0 }, { latitude: null, longitude: 0 },
    { latitude: "0", longitude: 0 }, { latitude: -90.000001, longitude: 0 }, { latitude: 0, longitude: 181 },
    { latitude: 0, longitude: 0, is_published: true }, { latitude: 0, longitude: 0, label: null }]) {
    assert.equal((await patch(location)).status, 400);
  }
  assert.deepEqual(rpcCalls, []);
  assert.equal((await request("1/profile", { ...operator, body: base })).status, 200);
  assert.equal(rpcCalls.at(-1).path, "/rest/v1/rpc/update_vendor_profile");
  assert.equal(Object.hasOwn(rpcCalls.at(-1).input, "p_location"), false);
});

test("a saved first position and a move reach the public map and correct vendor menu and detail", async () => {
  assert.deepEqual((await (await request("map")).json()).map(vendor => vendor.id), [2]);
  assert.equal((await patch({ latitude: 0, longitude: 0 })).status, 200);
  assert.equal(rpcCalls.at(-1).path, "/rest/v1/rpc/update_vendor_profile_with_location");
  assert.deepEqual((await (await request("map")).json())[0].location, { latitude: 0, longitude: 0, label: "" });
  assert.equal((await patch({ latitude: -43.531237, longitude: 172.6362, label: " Central Square " })).status, 200);
  const latestMap = await request("map");
  assert.equal(latestMap.headers.get("cache-control"), "no-store");
  const map = await latestMap.json();
  assert.deepEqual(map.map(vendor => vendor.id), [1, 2]);
  assert.deepEqual(map[0].location, { latitude: -43.53124, longitude: 172.6362, label: "Central Square" });
  assert.equal((await (await request("1")).json()).location_label, "Central Square");
  assert.equal((await (await request("1/menu")).json())[0].name, "Central Taco Truck special");
  assert.equal((await request("3/menu")).status, 404);
});

test("confirmed validation failure preserves state and an unknown outcome is surfaced as 503", async () => {
  const coords = { latitude: 20, longitude: 30 };
  assert.equal((await patch({ ...coords, label: "Reject fixture save" })).status, 400);
  assert.equal((await (await request("1", operator)).json()).location_label, "Central Square");
  assert.equal((await patch({ ...coords, label: "Uncertain fixture save" })).status, 503);
  assert.equal((await (await request("1/profile", operator)).json()).location.latitude, 20);
});
