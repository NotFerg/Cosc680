import assert from "node:assert/strict";
import { once } from "node:events";
import { after, before, mock, test } from "node:test";

const fixtureOrigin = "https://vendor-map-fixtures.example.test";
const realFetch = globalThis.fetch;
let server;
let responseBody;
let responseStatus;
let query;

before(async () => {
  process.env.SUPABASE_URL = fixtureOrigin;
  process.env.SUPABASE_PUBLISHABLE_KEY = "test-publishable-key";

  mock.method(globalThis, "fetch", async (input, options) => {
    query = new URL(input);
    assert.equal(query.origin, fixtureOrigin);
    assert.equal(options.method, "GET");
    const body =
      typeof responseBody === "function" ? responseBody(query) : responseBody;
    return Response.json(body, { status: responseStatus });
  });

  const { default: app } = await import("../src/app.js");
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
});

after(async () => {
  if (server?.listening) {
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
  mock.restoreAll();
});

function request(path, body, status = 200) {
  responseBody = body;
  responseStatus = status;
  return realFetch(
    `http://127.0.0.1:${server.address().port}/api/vendors${path}`,
  );
}

test("the public map route queries only published vendors and maps their embedded data", async () => {
  const response = await request("/map", [
    {
      id: 101,
      name: "Central Truck",
      vendor_locations: {
        latitude: -43.5,
        longitude: 172.6,
        location_label: "Harbour Truck",
      },
      vendor_status: { status: "sold_out" },
    },
    {
      id: 102,
      name: "Harbour Truck",
      vendor_locations: {
        latitude: "90",
        longitude: "-180",
        location_label: null,
      },
      vendor_status: null,
    },
    {
      id: 103,
      name: "Park Truck",
      vendor_locations: { latitude: 0, longitude: 0 },
      vendor_status: { status: "unexpected" },
    },
    { id: 104, name: "Truck Without Location", vendor_locations: null },
  ]);
  assert.equal(response.status, 200);
  assert.equal(query.pathname, "/rest/v1/vendors");
  assert.equal(query.searchParams.get("is_published"), "eq.true");
  assert.equal(
    query.searchParams.get("select"),
    "id,name,vendor_locations(latitude,longitude,location_label),vendor_status(status)",
  );
  assert.deepEqual(await response.json(), [
    {
      id: 101,
      name: "Central Truck",
      location: { latitude: -43.5, longitude: 172.6, label: "Harbour Truck" },
      status: "sold_out",
    },
    {
      id: 102,
      name: "Harbour Truck",
      location: { latitude: 90, longitude: -180, label: null },
      status: null,
    },
    {
      id: 103,
      name: "Park Truck",
      location: { latitude: 0, longitude: 0, label: null },
      status: null,
    },
  ]);
});

test("missing and invalid coordinates yield an empty successful result", async () => {
  const locations = [
    null,
    { latitude: 91, longitude: 172 },
    { latitude: -43, longitude: 181 },
    { latitude: null, longitude: 172 },
    { latitude: -43, longitude: "" },
    { latitude: "NaN", longitude: 172 },
    { latitude: false, longitude: 172 },
  ];
  const response = await request(
    "/map",
    locations.map((location, index) => ({
      id: index + 1,
      name: "Fixture Truck",
      vendor_locations: location,
    })),
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), []);
});

test("Supabase failures return safe error details", async () => {
  const response = await request(
    "/map",
    { code: "42501", message: "Fixture database internals" },
    401,
  );
  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), {
    message: "Could not load vendor map data",
  });
});

test("the existing vendor list, details, and menu routes retain their responses", async () => {
  const vendors = [
    { id: 101, name: "Central Truck", image_path: "101/truck.jpg" },
    { id: 102, name: "Harbour Truck", image_path: null },
  ];
  // Simulate vendor data returned by Supabase
  const list = await request("/", [
    { ...vendors[0], vendor_status: { status: "open" } },
    { ...vendors[1], vendor_status: null },
  ]);

  assert.equal(list.status, 200);

  // Verify that the query includes operating status
  assert.equal(
    query.searchParams.get("select"),
    "id,name,image_path,vendor_status(status)",
  );

  // Verify the response sent to the frontend
  assert.deepEqual(await list.json(), [
    {
      ...vendors[0],
      status: "open",
      imageUrl:
        fixtureOrigin + "/storage/v1/object/public/vendor-images/101/truck.jpg",
    },
    { ...vendors[1], status: null, imageUrl: null },
  ]);

  const vendor = {
    id: 101,
    name: "Central Truck",
    cuisine: "Pizza",
    description: "Fixture vendor",
  };
  const detail = await request("/101", (url) => {
    if (url.pathname === "/rest/v1/vendors") return [vendor];
    if (url.pathname === "/rest/v1/vendor_status") return [{ status: "open" }];
    return [];
  });
  assert.equal(detail.status, 200);
  assert.deepEqual(await detail.json(), {
    ...vendor,
    operatingHours: null,
    status: "open",
    estimatedWaitMinutes: null,
    location_label: null,
  });

  const invalid = await request("/not-a-vendor-id", []);
  assert.equal(invalid.status, 400);

  // The menu endpoint first checks that the vendor is public and then reads its menu.
  const items = [{ item_no: 1, name: "Pizza", price_nzd: 10 }];
  const menu = await request("/101/menu", (url) =>
    url.pathname === "/rest/v1/vendors" ? [vendor] : items,
  );
  assert.equal(menu.status, 200);
  assert.equal(query.pathname, "/rest/v1/menu_items");
  assert.equal(query.searchParams.get("vendor_id"), "eq.101");
  assert.deepEqual(await menu.json(), items);
});
