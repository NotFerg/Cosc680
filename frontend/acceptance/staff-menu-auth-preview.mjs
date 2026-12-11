import { createServer as createHttpServer } from "node:http";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { createServer as createViteServer } from "vite";
import { createStaffOrderFixture } from "../../backend/test-support/staff-order-fixture.js";

const host = "127.0.0.1";
const port = 4178;
const origin = `http://${host}:${port}`;
const password = "local-fixture-only";
const identities = {
  "customer@fixture.test": { token: "customer", id: "00000000-0000-4000-8000-000000000002" },
  "operator@fixture.test": { token: "employee", id: "00000000-0000-4000-8000-000000000001" },
};
const staff = createStaffOrderFixture();
staff.assignedVendorIds.delete(3);
const items = [{
  item_no: 1, name: "Fixture rice bowl", price_nzd: 12, description: "Vendor 1 only", is_available: true,
}, {
  item_no: 2, name: "Kūmara toastie", price_nzd: 9.5, description: "Roasted kūmara and cheddar", is_available: false,
}];

function send(res, status, payload) {
  if (payload === undefined) return res.writeHead(status).end();
  return res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(payload));
}

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString());
}

async function handleFixture(req, res) {
  const url = new URL(req.url, origin);
  if (req.method === "POST" && url.pathname === "/auth/v1/token" &&
      url.searchParams.get("grant_type") === "password") {
    const input = await readJson(req);
    const identity = Object.hasOwn(identities, input.email) && identities[input.email];
    if (!identity || input.password !== password) {
      return send(res, 400, { code: "invalid_credentials", message: "Invalid fixture login" });
    }
    return send(res, 200, {
      access_token: identity.token, refresh_token: `fixture-${identity.token}`,
      token_type: "bearer", expires_in: 3600,
      user: { id: identity.id, email: input.email },
    });
  }

  if (!["Bearer customer", "Bearer employee"].includes(req.headers.authorization)) {
    return send(res, 401, { message: "A fixture session is required" });
  }
  if (url.pathname === "/auth/v1/logout" && req.method === "POST") return send(res, 204);
  if (url.pathname === "/rest/v1/menu_items" && req.method === "GET") {
    if (req.headers.authorization !== "Bearer employee" || url.searchParams.get("vendor_id") !== "eq.1") {
      return send(res, 403, { message: "Fixture menu unavailable" });
    }
    const after = Number(url.searchParams.get("item_no")?.slice(3) ?? 0);
    const remaining = items.filter((item) => item.item_no > after);
    res.setHeader("Content-Range", remaining.length ? `0-${remaining.length - 1}/${remaining.length}` : "*/0");
    return send(res, 200, remaining);
  }
  if (req.method === "POST" && [
    "/rest/v1/rpc/create_staff_menu_item", "/rest/v1/rpc/update_staff_menu_item",
  ].includes(url.pathname)) {
    const input = await readJson(req);
    if (req.headers.authorization !== "Bearer employee" || input.p_vendor_id !== 1) {
      return send(res, 403, { code: "PT403", message: "Staff access to this vendor is required" });
    }
    if (url.pathname.endsWith("/create_staff_menu_item")) {
      const saved = {
        item_no: items.at(-1).item_no + 1, name: input.p_name, price_nzd: Number(input.p_price_nzd),
        description: input.p_description, is_available: true,
      };
      items.push(saved);
      return send(res, 200, saved);
    }
    const item = items.find((row) => row.item_no === input.p_item_no);
    if (!item) return send(res, 404, { code: "PT404", message: "Menu item not found" });
    Object.assign(item, input.p_changes);
    item.price_nzd = Number(item.price_nzd);
    return send(res, 200, item);
  }
  if (["/auth/v1/user", "/rest/v1/profiles", "/rest/v1/vendor_staff"].includes(url.pathname) &&
      req.method === "GET") return staff.handleSupabase(req, res);
  return send(res, 404, { message: "This fixture only supports sign-in and vendor 1 menu management" });
}

const fixture = createHttpServer((req, res) => {
  handleFixture(req, res).catch(() => send(res, 400, { message: "Invalid fixture request" }));
});
let api;
let vite;

async function close() {
  await vite?.close();
  await Promise.all([api, fixture].filter(server => server?.listening).map(server =>
    new Promise(resolve => server.close(resolve))));
}

try {
  fixture.listen(0, host);
  await once(fixture, "listening");
  const fixtureUrl = `http://${host}:${fixture.address().port}`;
  // Pin every connection to loopback. Vite does not read project env files in this preview.
  process.env.SUPABASE_URL = fixtureUrl;
  process.env.SUPABASE_PUBLISHABLE_KEY = "local-fixture-key";
  process.env.FRONTEND_ORIGIN = origin;
  process.env.VITE_SUPABASE_URL = origin;
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = "local-fixture-key";
  process.env.VITE_API_BASE_URL = "";

  const { default: app } = await import("../../backend/src/app.js");
  api = app.listen(0, host);
  await once(api, "listening");
  vite = await createViteServer({
    root: fileURLToPath(new URL("../", import.meta.url)),
    envDir: false,
    server: {
      host, port, strictPort: true,
      proxy: { "/api": `http://${host}:${api.address().port}`, "/auth/v1": fixtureUrl },
    },
  });
  await vite.listen();
  console.log(`Shared vendor menu preview at ${origin}/vendors/1/manage-menu`);
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, () => { void close(); });
  }
} catch (error) {
  await close();
  throw error;
}
