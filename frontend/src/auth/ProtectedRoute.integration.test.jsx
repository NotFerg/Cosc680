// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";

import { MemoryRouter, useLocation } from "react-router";

import App from "../App.jsx";
import { AuthProvider } from "./AuthProvider.jsx";

vi.mock("../lib/supabase.js", () => ({
  supabase: null,
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function createSession(expiresAt = Math.floor(Date.now() / 1000) + 3600) {
  return {
    access_token: "mock-access-token",
    expires_at: expiresAt,
    user: {
      id: "user-123",
      email: "customer@example.com",
    },
  };
}

function createMockClient(session = null) {
  let listener;

  const client = {
    auth: {
      getSession: vi.fn().mockResolvedValue({
        data: { session },
        error: null,
      }),

      onAuthStateChange: vi.fn((callback) => {
        listener = callback;

        return {
          data: {
            subscription: {
              unsubscribe: vi.fn(),
            },
          },
        };
      }),
    },
  };

  return {
    client,

    emit(event, nextSession) {
      listener?.(event, nextSession);
    },
  };
}

function LocationObserver() {
  const location = useLocation();

  return <p data-testid='current-path'>{location.pathname}</p>;
}

function renderApplication(client, path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider client={client}>
        <App />
        <LocationObserver />
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe("Protected route integration", () => {
  it("loads and refreshes the signed-in vendor queue, and clears it when access ends", async () => {
    const order = {
      id: "order-a",
      reference: "order-001",
      status: "ready_for_pickup",
      receivedAt: "2026-12-01T00:00:00Z",
      items: [{ id: 1, name: "Pie", quantity: 2 }],
      totalCents: 1200,
      currency: "NZD",
    };
    const fetchOrders = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(Response.json([order]))
      .mockResolvedValueOnce(Response.json([order]))
      .mockResolvedValueOnce(Response.json([order]))
      .mockResolvedValueOnce(new Response(null, { status: 403 }));
    vi.stubGlobal("fetch", fetchOrders);
    renderApplication(
      createMockClient(createSession()).client,
      "/vendors/17/orders",
    );

    expect((await screen.findByRole("alert")).textContent).toMatch(/refresh/i);
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    const row = await screen.findByRole("link", { name: /#order-a.*Ready for Pickup/i });
    expect(screen.getByTestId("current-path").textContent).toBe("/vendors/17/dashboard");
    expect(screen.queryByRole("link", { name: "Orders" })).toBeNull();
    expect(screen.getByText("Daily Sales")).toBeTruthy();
    fireEvent.click(row);
    expect(screen.getByText("Pie")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Collected" }).disabled).toBe(false);
    fireEvent.click(screen.getByRole("link", { name: /.+Dashboard$/i }));
    fireEvent.click(screen.getByRole("button", { name: "Completed orders" }));
    expect(await screen.findByText("No completed orders.")).toBeTruthy();
    expect(screen.queryByText("Pie")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Current orders" }));
    fireEvent.click(await screen.findByRole("link", { name: /#order-a.*Ready for Pickup/i }));
    expect(fetchOrders).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/vendors\/17\/orders\?list=dashboard$/),
      expect.objectContaining({
        headers: { Authorization: "Bearer mock-access-token" },
      }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/access/i);
    expect(screen.queryByText(/#order-a/)).toBeNull();
    expect(screen.queryByText("Pie")).toBeNull();
  });

  it("advances a live order using its ID, preserves its details and shows the saved order in history", async () => {
    const order = {
      id: "7d731dbd-56ef-4a36-83ec-e028b355cc33",
      reference: "order-007",
      status: "received",
      receivedAt: "2026-12-01T00:00:00Z",
      items: [{ id: 1, name: "Pie", quantity: 2 }],
      totalCents: 1200,
      currency: "NZD",
    };
    const fetchOrders = vi.fn(async (url, options) => {
      if (options.method === "PATCH") {
        expect(url).toMatch(
          new RegExp("/api/vendors/17/orders/" + order.id + "/status$"),
        );
        expect(options.headers.Authorization).toBe("Bearer mock-access-token");
        order.status = JSON.parse(options.body).status;
        return Response.json({ id: order.id, status: order.status });
      }
      return Response.json([order]);
    });
    vi.stubGlobal("fetch", fetchOrders);
    renderApplication(
      createMockClient(createSession()).client,
      "/vendors/17/orders",
    );
    fireEvent.click(await screen.findByRole("link", { name: new RegExp(order.id + ".*Received") }));
    expect(screen.getByText("#" + order.id)).toBeTruthy();
    expect(screen.queryByText("#007")).toBeNull();
    expect(screen.getByRole("button", { name: "Collected" }).disabled).toBe(true);
    for (const label of ["Preparing", "Ready for Pickup", "Collected"]) {
      expect(screen.getByText("Pie")).toBeTruthy();
      const action = screen.getByRole("button", { name: label });
      expect(action.disabled).toBe(false);
      fireEvent.click(action);
      await waitFor(() => expect(action.getAttribute("aria-current")).toBe("step"));
    }
    fireEvent.click(screen.getByRole("link", { name: "Dashboard" }));
    await screen.findByText("No active orders.");
    fireEvent.click(screen.getByRole("button", { name: "Completed orders" }));
    fireEvent.click(await screen.findByRole("link", { name: new RegExp(order.id + ".*Collected") }));
    expect(screen.getByText("Pie")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Collected" }).disabled).toBe(true);
    expect(
      fetchOrders.mock.calls
        .filter(([, options]) => options.method === "PATCH")
        .map(([, options]) => JSON.parse(options.body).status),
    ).toEqual(["preparing", "ready_for_pickup", "collected"]);
  });

  it("allows unauthenticated users to access the public home page", async () => {
    const mock = createMockClient();

    renderApplication(mock.client, "/");

    expect(
      await screen.findByRole("link", { name: "Continue as Guest" }),
    ).toBeTruthy();

    expect(screen.getByTestId("current-path").textContent).toBe("/");

    expect(screen.queryByText("You are logged in.")).toBeNull();
  });

  it("redirects unauthenticated users from a protected URL to login", async () => {
    const mock = createMockClient();

    renderApplication(mock.client, "/account");

    expect(
      await screen.findByRole("heading", {
        name: "Log In",
      }),
    ).toBeTruthy();

    expect(screen.getByTestId("current-path").textContent).toBe("/login");

    expect(screen.queryByText("You are logged in.")).toBeNull();
  });

  it("allows authenticated users to access a protected URL", async () => {
    const mock = createMockClient(createSession());

    renderApplication(mock.client, "/account");

    expect(
      await screen.findByRole("heading", {
        name: "Welcome to ChowChurch",
      }),
    ).toBeTruthy();

    expect(screen.getByText("customer@example.com")).toBeTruthy();

    expect(screen.getByTestId("current-path").textContent).toBe("/account");
  });

  it("does not display protected content while restoring the session", async () => {
    const mock = createMockClient();
    let resolveSession;

    mock.client.auth.getSession.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveSession = resolve;
        }),
    );

    renderApplication(mock.client, "/account");

    expect(screen.getByRole("status").textContent).toBe(
      "Checking your session…",
    );

    expect(screen.queryByText("Welcome to ChowChurch")).toBeNull();

    expect(screen.queryByText("Log In")).toBeNull();

    expect(screen.getByTestId("current-path").textContent).toBe("/account");

    await act(async () => {
      resolveSession({
        data: { session: createSession() },
        error: null,
      });
    });

    expect(await screen.findByText("Welcome to ChowChurch")).toBeTruthy();
  });

  it("denies access when the existing session has expired", async () => {
    const expiredSession = createSession(Math.floor(Date.now() / 1000) - 60);

    const mock = createMockClient(expiredSession);

    renderApplication(mock.client, "/account");

    expect(
      await screen.findByRole("heading", {
        name: "Log In",
      }),
    ).toBeTruthy();

    expect(screen.getByTestId("current-path").textContent).toBe("/login");

    expect(screen.queryByText("You are logged in.")).toBeNull();
  });

  it("redirects authenticated users from login to their account", async () => {
    const mock = createMockClient(createSession());

    renderApplication(mock.client, "/login");

    expect(
      await screen.findByRole("heading", {
        name: "Welcome to ChowChurch",
      }),
    ).toBeTruthy();

    expect(screen.getByTestId("current-path").textContent).toBe("/account");
  });

  it("denies continued access after a signed-out authentication event", async () => {
    const mock = createMockClient(createSession());

    renderApplication(mock.client, "/account");

    await screen.findByText("Welcome to ChowChurch");

    await act(async () => {
      mock.emit("SIGNED_OUT", null);
    });

    expect(
      await screen.findByRole("heading", {
        name: "Log In",
      }),
    ).toBeTruthy();

    expect(screen.getByTestId("current-path").textContent).toBe("/login");

    expect(screen.queryByText("Welcome to ChowChurch")).toBeNull();

    expect(screen.queryByText("customer@example.com")).toBeNull();
  });
});
