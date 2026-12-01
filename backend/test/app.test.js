import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";

test("the hosted API responds to health checks with the configured browser origin", async () => {
  process.env.SUPABASE_URL = "https://supabase.example.test";
  process.env.SUPABASE_PUBLISHABLE_KEY = "test-publishable-key";
  process.env.FRONTEND_ORIGIN = "https://chowchurch.example.test";

  const { default: app } = await import("../src/dev.js");
  const server = app.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const response = await fetch(
      `http://127.0.0.1:${server.address().port}/api/health`,
      {
        headers: { Origin: process.env.FRONTEND_ORIGIN },
      },
    );
    assert.equal(response.status, 200);
    assert.equal(
      response.headers.get("access-control-allow-origin"),
      process.env.FRONTEND_ORIGIN,
    );
    assert.deepEqual(await response.json(), { status: "ok" });
  } finally {
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
});
