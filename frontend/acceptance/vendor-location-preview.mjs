import { createServer } from "node:http";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { createServer as createViteServer } from "vite";
import { createVendorLocationFixture } from "../../backend/test-support/vendor-location-fixture.js";

const host = "127.0.0.1";
const port = 4179;
const origin = `http://${host}:${port}`;
const { handle } = createVendorLocationFixture();
const fixture = createServer((req, res) => {
  handle(req, res).catch(() => res.writeHead(500).end());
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
  Object.assign(process.env, {
    SUPABASE_URL: fixtureUrl,
    SUPABASE_PUBLISHABLE_KEY: "local-fixture-key",
    FRONTEND_ORIGIN: origin,
    VITE_SUPABASE_URL: origin,
    VITE_SUPABASE_PUBLISHABLE_KEY: "local-fixture-key",
    VITE_API_BASE_URL: "",
  });

  const { default: app } = await import("../../backend/src/app.js");
  api = app.listen(0, host);
  await once(api, "listening");
  vite = await createViteServer({
    configFile: false,
    root: fileURLToPath(new URL("../", import.meta.url)),
    envDir: false,
    plugins: [(await import("@vitejs/plugin-react")).default()],
    server: {
      host, port, strictPort: true,
      proxy: { "/api": `http://${host}:${api.address().port}`, "/auth/v1": fixtureUrl },
    },
  });
  await vite.listen();
  console.log(`Location fixture preview: ${origin}/vendors/1/profile`);
  for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => { void close(); });
} catch (error) {
  await close();
  throw error;
}
