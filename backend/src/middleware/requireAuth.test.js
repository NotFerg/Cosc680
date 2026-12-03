import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequireAuth } from "./requireAuth.js";

function createTestContext(authorization) {
  const req = {
    headers: {},
  };

  if (authorization !== undefined) {
    req.headers.authorization = authorization;
  }

  const res = {
    statusCode: null,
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

  let nextCalls = 0;

  function next() {
    nextCalls++;
  }

  return {
    req,
    res,
    next,
    getNextCalls: () => nextCalls,
  };
}

test("rejects requests without an authorization header", async () => {
  const context = createTestContext();

  const client = {
    auth: {
      getUser() {
        assert.fail("getUser should not be called");
      },
    },
  };

  const middleware = createRequireAuth(client);

  await middleware(
    context.req,
    context.res,
    context.next,
  );

  assert.equal(context.res.statusCode, 401);
  assert.equal(context.getNextCalls(), 0);
});

test("rejects invalid authorization header format", async () => {
  const context = createTestContext("Basic abc123");

  const client = {
    auth: {
      getUser() {
        assert.fail("getUser should not be called");
      },
    },
  };

  const middleware = createRequireAuth(client);

  await middleware(
    context.req,
    context.res,
    context.next,
  );

  assert.equal(context.res.statusCode, 401);
  assert.equal(context.getNextCalls(), 0);
});

test("rejects an empty bearer token", async () => {
  const context = createTestContext("Bearer ");

  const client = {
    auth: {
      getUser() {
        assert.fail("getUser should not be called");
      },
    },
  };

  const middleware = createRequireAuth(client);

  await middleware(
    context.req,
    context.res,
    context.next,
  );

  assert.equal(context.res.statusCode, 401);
  assert.equal(context.getNextCalls(), 0);
});

test("accepts a valid access token", async () => {
  const context = createTestContext("Bearer valid-token");

  let receivedToken;

  const client = {
    auth: {
      async getUser(token) {
        receivedToken = token;

        return {
          data: {
            user: {
              id: "customer-123",
            },
          },
          error: null,
        };
      },
    },
  };

  const middleware = createRequireAuth(client);

  await middleware(
    context.req,
    context.res,
    context.next,
  );

  assert.equal(receivedToken, "valid-token");
  assert.equal(context.req.auth.userId, "customer-123");
  assert.equal(context.getNextCalls(), 1);
  assert.equal(context.res.statusCode, null);
});

test("rejects an invalid access token", async () => {
  const context = createTestContext("Bearer invalid-token");

  const client = {
    auth: {
      async getUser() {
        return {
          data: { user: null },
          error: {
            status: 401,
            message: "Invalid JWT",
          },
        };
      },
    },
  };

  const middleware = createRequireAuth(client);

  await middleware(context.req, context.res, context.next);

  assert.equal(context.res.statusCode, 401);
  assert.equal(context.getNextCalls(), 0);
  assert.equal(context.req.auth, undefined);
});

test("rejects an expired access token", async () => {
  const context = createTestContext("Bearer expired-token");

  const client = {
    auth: {
      async getUser() {
        return {
          data: { user: null },
          error: {
            status: 401,
            message: "JWT expired",
          },
        };
      },
    },
  };

  const middleware = createRequireAuth(client);

  await middleware(context.req, context.res, context.next);

  assert.equal(context.res.statusCode, 401);
  assert.equal(context.getNextCalls(), 0);
  assert.equal(context.req.auth, undefined);
});

test("rejects requests when the authentication service fails", async () => {
  const context = createTestContext("Bearer test-token");

  const client = {
    auth: {
      async getUser() {
        return {
          data: { user: null },
          error: {
            status: 503,
            message: "Internal authentication service error",
          },
        };
      },
    },
  };

  const middleware = createRequireAuth(client);

  await middleware(context.req, context.res, context.next);

  assert.equal(context.res.statusCode, 503);

  assert.deepEqual(context.res.body, {
    message: "Authentication service unavailable",
  });

  assert.equal(context.getNextCalls(), 0);
  assert.equal(context.req.auth, undefined);
});

test("rejects requests when token verification throws an exception", async () => {
  const context = createTestContext("Bearer test-token");

  const client = {
    auth: {
      async getUser() {
        throw new Error("Internal network failure");
      },
    },
  };

  const middleware = createRequireAuth(client);

  await middleware(context.req, context.res, context.next);

  assert.equal(context.res.statusCode, 503);

  assert.deepEqual(context.res.body, {
    message: "Authentication service unavailable",
  });

  assert.equal(context.getNextCalls(), 0);
  assert.equal(context.req.auth, undefined);
});

test("rejects authentication results without a user", async () => {
  const context = createTestContext("Bearer test-token");

  const client = {
    auth: {
      async getUser() {
        return {
          data: { user: null },
          error: null,
        };
      },
    },
  };

  const middleware = createRequireAuth(client);

  await middleware(context.req, context.res, context.next);

  assert.equal(context.res.statusCode, 401);
  assert.equal(context.getNextCalls(), 0);
  assert.equal(context.req.auth, undefined);
});

test("rejects an empty user ID", async () => {
  const context = createTestContext("Bearer test-token");

  const client = {
    auth: {
      async getUser() {
        return {
          data: {
            user: { id: "" },
          },
          error: null,
        };
      },
    },
  };

  const middleware = createRequireAuth(client);

  await middleware(context.req, context.res, context.next);

  assert.equal(context.res.statusCode, 401);
  assert.equal(context.getNextCalls(), 0);
  assert.equal(context.req.auth, undefined);
});

test("accepts a case-insensitive bearer authentication scheme", async () => {
  const context = createTestContext("bearer valid-token");

  const client = {
    auth: {
      async getUser(token) {
        assert.equal(token, "valid-token");

        return {
          data: {
            user: { id: "customer-123" },
          },
          error: null,
        };
      },
    },
  };

  const middleware = createRequireAuth(client);

  await middleware(context.req, context.res, context.next);

  assert.equal(context.getNextCalls(), 1);
  assert.equal(context.req.auth.userId, "customer-123");
  assert.equal(context.res.statusCode, null);
});

test("rejects bearer tokens containing whitespace", async () => {
  const context = createTestContext("Bearer invalid token");

  let verificationCalls = 0;

  const client = {
    auth: {
      async getUser() {
        verificationCalls++;
      },
    },
  };

  const middleware = createRequireAuth(client);

  await middleware(context.req, context.res, context.next);

  assert.equal(context.res.statusCode, 401);
  assert.equal(verificationCalls, 0);
  assert.equal(context.getNextCalls(), 0);
});

test("rejects authentication errors even when user data is present", async () => {
  const context = createTestContext("Bearer invalid-token");

  const client = {
    auth: {
      async getUser() {
        return {
          data: {
            user: { id: "customer-123" },
          },
          error: {
            status: 401,
            message: "Invalid access token",
          },
        };
      },
    },
  };

  const middleware = createRequireAuth(client);

  await middleware(context.req, context.res, context.next);

  assert.equal(context.res.statusCode, 401);
  assert.equal(context.getNextCalls(), 0);
  assert.equal(context.req.auth, undefined);
});
