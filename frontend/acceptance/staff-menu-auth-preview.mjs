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
const controlItem = {
  item_no: 1, name: "Fixture rice bowl", price_nzd: 12, description: "Vendor 1 only", is_available: true,
};

function send(res, status, payload) {
  if (payload === undefined) return res.writeHead(status).end();
  return res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(payload));
}

async function handleFixture(req, res) {
  const url = new URL(req.url, origin);
  if (req.method === "POST" && url.pathname === "/auth/v1/token" &&
      url.searchParams.get("grant_type") === "password") {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const input = JSON.parse(Buffer.concat(chunks).toString());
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
    res.setHeader("Content-Range", "0-0/1");
    return send(res, 200, [controlItem]);
  }
  if (["/auth/v1/user", "/rest/v1/profiles", "/rest/v1/vendor_staff"].includes(url.pathname) &&
      req.method === "GET") return staff.handleSupabase(req, res);
  return send(res, 404, { message: "This fixture only supports sign-in and reading the menu" });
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
  console.log(`Staff menu authorization preview at ${origin}/vendors/1/manage-menu`);
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, () => { void close(); });
  }
} catch (error) {
  await close();
  throw error;
}
