import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createRequireAuth } from "./requireAuth.js";

let server;
let baseUrl;
let protectedHandlerCalls = 0;

const client = {
  auth: {
    async getUser(token) {
      if (token === "valid-token") {
        return {
          data: {
            user: {
              id: "customer-123",
            },
          },
          error: null,
        };
      }

      if (token === "service-error-token") {
        return {
          data: { user: null },
          error: {
            status: 503,
            message: "Internal service failure",
          },
        };
      }

      return {
        data: { user: null },
        error: {
          status: 401,
          message: "Invalid access token",
        },
      };
    },
  },
};

before(async () => {
  const app = express();

  app.use(express.json());

  app.get("/api/public-menu", (req, res) => {
    return res.status(200).json({
      message: "Public menu",
    });
  });

  app.post(
    "/api/test-orders",
    createRequireAuth(client),
    (req, res) => {
      protectedHandlerCalls++;

      return res.status(200).json({
        userId: req.auth.userId,
      });
    },
  );

  await new Promise((resolve, reject) => {
    server = app.listen(0, "127.0.0.1", resolve);
    server.once("error", reject);
  });

  const address = server.address();

  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => {
        if (error) {
          reject(error);
        } else {
          resolve();
        }
      });
    });
  }
});

test("allows public menu access without authentication", async () => {
  const response = await fetch(
    `${baseUrl}/api/public-menu`,
  );

  assert.equal(response.status, 200);

  const body = await response.json();

  assert.deepEqual(body, {
    message: "Public menu",
  });
});

test("rejects unauthenticated order requests", async () => {
  const callsBefore = protectedHandlerCalls;

  const response = await fetch(
    `${baseUrl}/api/test-orders`,
    {
      method: "POST",
    },
  );

  assert.equal(response.status, 401);
  await response.json();

  assert.equal(
    protectedHandlerCalls,
    callsBefore,
  );
});

test("rejects order requests with an invalid token", async () => {
  const callsBefore = protectedHandlerCalls;

  const response = await fetch(
    `${baseUrl}/api/test-orders`,
    {
      method: "POST",
      headers: {
        Authorization: "Bearer invalid-token",
      },
    },
  );

  assert.equal(response.status, 401);
  await response.json();

  assert.equal(
    protectedHandlerCalls,
    callsBefore,
  );
});

test("allows requests with a valid access token", async () => {
  const callsBefore = protectedHandlerCalls;

  const response = await fetch(
    `${baseUrl}/api/test-orders`,
    {
      method: "POST",
      headers: {
        Authorization: "Bearer valid-token",
      },
    },
  );

  assert.equal(response.status, 200);

  const body = await response.json();

  assert.deepEqual(body, {
    userId: "customer-123",
  });

  assert.equal(
    protectedHandlerCalls,
    callsBefore + 1,
  );
});

test("rejects requests when authentication service is unavailable", async () => {
  const callsBefore = protectedHandlerCalls;

  const response = await fetch(
    `${baseUrl}/api/test-orders`,
    {
      method: "POST",
      headers: {
        Authorization: "Bearer service-error-token",
      },
    },
  );

  assert.equal(response.status, 503);

  const body = await response.json();

  assert.deepEqual(body, {
    message: "Authentication service unavailable",
  });

  assert.equal(
    protectedHandlerCalls,
    callsBefore,
  );
});

test("does not trust a client-supplied customer identity", async () => {
  const response = await fetch(
    `${baseUrl}/api/test-orders`,
    {
      method: "POST",
      headers: {
        Authorization: "Bearer valid-token",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        customerId: "another-customer-456",
      }),
    },
  );

  assert.equal(response.status, 200);

  const body = await response.json();

  assert.deepEqual(body, {
    userId: "customer-123",
  });
});
