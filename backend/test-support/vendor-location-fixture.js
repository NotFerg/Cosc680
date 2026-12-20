const operators = {
  "operator@fixture.test": { id: "location-operator", vendors: [1, 3], role: "operator" },
  "other@fixture.test": { id: "location-other", vendors: [2], role: "operator" },
  "customer@fixture.test": { id: "location-customer", vendors: [], role: "customer" },
};

export const locationFixturePassword = "local-fixture-only";

export function createVendorLocationFixture() {
  const vendors = [
    { id: 1, name: "Central Taco Truck", cuisine: "Mexican", is_published: true },
    { id: 2, name: "Harbour Burger Truck", cuisine: "Burgers", is_published: true },
    { id: 3, name: "Unpublished Dumpling Truck", cuisine: "Dumplings", is_published: false },
  ].map(vendor => ({ ...vendor, description: "Local fixture", image_path: null }));
  const locations = new Map([
    [2, { latitude: -43.60154, longitude: 172.72047, location_label: "Harbour" }],
    [3, { latitude: -43.525, longitude: 172.625, location_label: "Staff only" }],
  ]);
  const hours = new Map();
  const rpcCalls = [];

  async function handle(req, res) {
    const url = new URL(req.url, "http://127.0.0.1");
    const send = (status, body) => {
      if (body === undefined) return res.writeHead(status).end();
      return res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(body));
    };
    async function read() {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      return JSON.parse(Buffer.concat(chunks).toString());
    }

    const identity = Object.values(operators).find(user => req.headers.authorization === `Bearer ${user.id}`);
    const query = url.searchParams;
    const id = Number((query.get("vendor_id") ?? query.get("id"))?.replace("eq.", ""));
    const vendor = vendors.find(row => row.id === id);
    const status = { vendor_id: id, status: "open", updated_at: "2026-12-20T00:00:00Z" };
    const path = url.pathname;
    if (path === "/auth/v1/token" && req.method === "POST") {
      const { email, password } = await read();
      const user = Object.hasOwn(operators, email) && operators[email];
      if (!user || password !== locationFixturePassword) return send(400, { message: "Invalid fixture login" });
      return send(200, {
        access_token: user.id, refresh_token: user.id, token_type: "bearer",
        expires_in: 3600, user: { id: user.id, email },
      });
    }
    if (path === "/auth/v1/user") {
      return identity ? send(200, { id: identity.id }) : send(401, { message: "Fixture login required" });
    }
    if (path === "/auth/v1/logout") return send(204);
    if (path === "/rest/v1/profiles") {
      return send(200, identity?.role === "operator" ? [{ id: identity.id }] : []);
    }
    if (path === "/rest/v1/vendor_staff") {
      return send(200, identity?.vendors.includes(id) ? [{ vendor_id: id }] : []);
    }
    if (path === "/rest/v1/vendors") {
      const rows = vendors.filter(row =>
        (!query.has("id") || row.id === id) &&
        (query.has("is_published") ? row.is_published : row.is_published || identity?.vendors.includes(row.id)));
      return send(200, rows.map(row => ({
        ...row, vendor_locations: locations.get(row.id) ?? null, vendor_status: { status: "open" },
      })));
    }
    if (path === "/rest/v1/vendor_locations") {
      const location = locations.get(id);
      return send(200, location && (vendor?.is_published || identity?.vendors.includes(id)) ? [location] : []);
    }
    if (path === "/rest/v1/vendor_business_hours") return send(200, hours.get(id) ?? []);
    if (path === "/rest/v1/vendor_status") return send(200, vendor ? [status] : []);
    if (path === "/rest/v1/wait_estimates") return send(200, []);
    if (path === "/rest/v1/menu_items") {
      return send(200, [{ item_no: 1, name: `${vendor.name} special`, price_nzd: 12, is_available: true }]);
    }
    if (/^\/rest\/v1\/rpc\/update_vendor_profile(_with_location)?$/.test(path) && req.method === "POST") {
      const input = await read();
      rpcCalls.push({ path, input });
      const { p_vendor_id: vendorId, p_location: location } = input;
      const target = vendors.find(row => row.id === vendorId);
      if (!identity?.vendors.includes(vendorId) || !target) return send(403, { code: "PT403" });
      if (location?.label === "Reject fixture save") return send(400, { code: "PT400" });
      Object.assign(target, { name: input.p_name, cuisine: input.p_cuisine, description: input.p_description });
      hours.set(vendorId, input.p_business_hours.map(day => ({
        day_of_week: day.dayOfWeek, opening_time: day.openingTime, closing_time: day.closingTime, is_closed: day.isClosed,
      })));
      if (location) {
        locations.set(vendorId, {
          latitude: Number(location.latitude.toFixed(5)),
          longitude: Number(location.longitude.toFixed(5)),
          location_label: location.label ?? locations.get(vendorId)?.location_label ?? "",
        });
      }
      if (location?.label === "Uncertain fixture save") return send(503, { code: "fixture_uncertain" });
      return send(200, vendorId);
    }
    return send(404, { message: "Unsupported Location fixture operation" });
  }

  return { handle, rpcCalls };
}
