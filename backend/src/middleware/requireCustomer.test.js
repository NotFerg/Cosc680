import { test } from "node:test";
import assert from "node:assert/strict";

import {
  createRequireCustomer,
} from "./requireCustomer.js";

async function runMiddleware(
  auth,
  findProfile,
) {
  const req = { auth };

  const res = {
    statusCode: 200,
    body: null,

    status(code) {
      this.statusCode = code;
      return this;
    },

    json(body) {
      this.body = body;
      return this;
    },
  };

  let nextCalled = false;

  const middleware =
    createRequireCustomer(findProfile);

  await middleware(req, res, () => {
    nextCalled = true;
  });

  return { req, res, nextCalled };
}

const validProfile = {
  id: "profile-1",
  auth_user_id: "user-1",
  role: "customer",
};

// UT01
test("allows a valid customer", async () => {
  const result = await runMiddleware(
    { userId: "user-1" },
    async () => validProfile,
  );

  assert.equal(result.nextCalled, true);
  assert.equal(result.req.auth.profileId, "profile-1");
  assert.equal(result.req.auth.role, "customer");
});

// UT02
test("rejects unauthenticated users", async () => {
  const result = await runMiddleware(
    undefined,
    async () => validProfile,
  );

  assert.equal(result.res.statusCode, 401);
  assert.equal(result.nextCalled, false);
});

// UT03
test("rejects users without a profile", async () => {
  const result = await runMiddleware(
    { userId: "user-1" },
    async () => null,
  );

  assert.equal(result.res.statusCode, 403);
  assert.equal(result.nextCalled, false);
});

// UT04
test("rejects operators", async () => {
  const result = await runMiddleware(
    { userId: "user-1" },
    async () => ({
      ...validProfile,
      role: "operator",
    }),
  );

  assert.equal(result.res.statusCode, 403);
  assert.equal(result.nextCalled, false);
});

// UT05
test("rejects profiles belonging to another user", async () => {
  const result = await runMiddleware(
    { userId: "user-1" },
    async () => ({
      ...validProfile,
      auth_user_id: "user-2",
    }),
  );

  assert.equal(result.res.statusCode, 403);
  assert.equal(result.nextCalled, false);
});

// UT06
test("rejects requests when profile lookup fails", async () => {
  const result = await runMiddleware(
    { userId: "user-1" },
    async () => {
      throw new Error("Database unavailable");
    },
  );

  assert.equal(result.res.statusCode, 503);
  assert.equal(result.nextCalled, false);
});
