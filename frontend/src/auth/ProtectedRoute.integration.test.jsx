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

// vi.mock("../lib/supabase.js", () => ({
//   supabase: null,
// }));

vi.mock("../lib/supabase.js", () => ({
  supabase: {
    from: () => ({
      select: async () => ({
        data: [],
        error: null,
      }),
    }),
  },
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
  it("combines Auckland date, status and search filters through order details", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date("2026-12-14T11:30:00Z"));
      const orders = [
        "received",
        "preparing",
        "ready_for_pickup",
        "collected",
        "collected",
      ].map((status, i) => ({
        id: "Abc-" + i,
        status,
        customerName: i === 1 ? "LaPaglia, David" : null,
        receivedAt: i === 4 ? "2026-12-14T10:59:59Z" : "2026-12-14T11:00:00Z",
        collectedAt: i === 4 ? "2026-12-14T11:10:00Z" : null,
        currency: "NZD",
        totalCents: 500,
      }));
      const fetchOrders = vi.fn(async (url) =>
        Response.json(
          url.includes("date=2026-12-14")
            ? orders.slice(4)
            : orders.slice(0, 4),
        ),
      );
      vi.stubGlobal("fetch", fetchOrders);
      renderApplication(
        createMockClient(createSession()).client,
        "/vendors/17/dashboard",
      );
      const change = (label, value) =>
        fireEvent.change(screen.getByLabelText(label), { target: { value } });
      const rows = () => screen.queryAllByRole("link", { name: /#Abc-/ });
      await screen.findByRole("searchbox");
      expect(rows()).toHaveLength(4);
      expect(screen.getByLabelText("Order date").value).toBe("2026-12-15");
      expect(
        screen.getByText("Daily Sales").nextElementSibling.textContent,
      ).toBe("$5.00");
      for (const term of [
        "david",
        "LAPAGLIA",
        " David  LaPaglia ",
        "lapaglia, david",
        "#ABC-1",
        "bc-1",
      ]) {
        change("Search orders", term);
        expect(rows()).toHaveLength(1);
        expect(rows()[0].textContent).toContain("#Abc-1");
      }
      change("Status", "received");
      expect(rows()).toHaveLength(0);
      change("Status", "preparing");
      fireEvent.click(rows()[0]);
      fireEvent.click(screen.getByRole("link", { name: "Dashboard" }));
      expect(screen.getByRole("searchbox").value).toBe("bc-1");
      expect(screen.getByLabelText("Status").value).toBe("preparing");
      change("Search orders", "");
      for (const order of orders.slice(0, 4)) {
        change("Status", order.status);
        expect(rows()).toHaveLength(1);
        expect(rows()[0].textContent).toContain(order.id);
      }
      change("Status", "");
      expect(rows()).toHaveLength(4);
      expect(fetchOrders).toHaveBeenCalledTimes(1);
      change("Order date", "2026-12-14");
      await screen.findByText("#Abc-4");
      expect(rows()).toHaveLength(1);
      expect(
        screen.getByText("Daily Sales").nextElementSibling.textContent,
      ).toBe("$5.00");
      change("Order date", "");
      await waitFor(() => expect(rows()).toHaveLength(4));
      expect(fetchOrders).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows a new order automatically after 10 seconds", async () => {
    vi.useFakeTimers();

    try {
      // Keep the dashboard and order on the same Auckland date
      vi.setSystemTime(new Date("2026-12-15T00:00:00Z"));

      const order = {
        id: "order-a",
        status: "received",
        receivedAt: new Date().toISOString(),
        totalCents: 1200,
        currency: "NZD",
      };

      // Initially empty, then a customer places an order
      const fetchOrders = vi
        .fn()
        .mockResolvedValueOnce(Response.json([]))
        .mockResolvedValueOnce(Response.json([order]));

      vi.stubGlobal("fetch", fetchOrders);

      // Simulate an authenticated operator opening the dashboard
      const { client } = createMockClient(createSession());

      await act(async () => {
        renderApplication(client, "/vendors/17/dashboard");
      });

      // No refresh before 10 seconds
      await act(() => vi.advanceTimersByTimeAsync(9_999));

      expect(fetchOrders).toHaveBeenCalledTimes(1);
      expect(screen.queryByText("#order-a")).toBeNull();

      // Automatic refresh at 10 seconds
      await act(() => vi.advanceTimersByTimeAsync(1));

      expect(fetchOrders).toHaveBeenCalledTimes(2);

      // Verify the new order appears automatically
      expect(
        screen.getByRole("link", { name: /#order-a.*Received/i }),
      ).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it("clears the queue and cancels polling on logout", async () => {
    vi.useFakeTimers();

    try {
      const mock = createMockClient(createSession());

      const order = {
        id: "order-a",
        status: "received",
        receivedAt: new Date().toISOString(),
        totalCents: 1200,
        currency: "NZD",
      };

      // Load one order and leave the next request unfinished
      const refresh = Promise.withResolvers();

      const fetchOrders = vi
        .fn()
        .mockResolvedValueOnce(Response.json([order]))
        .mockReturnValueOnce(refresh.promise);

      vi.stubGlobal("fetch", fetchOrders);

      // Open the vendor dashboard
      await act(async () => {
        renderApplication(mock.client, "/vendors/17/dashboard");
      });

      expect(screen.getByText("#order-a")).toBeTruthy();

      // Trigger automatic refresh
      await act(() => vi.advanceTimersByTimeAsync(10_000));

      expect(fetchOrders).toHaveBeenCalledTimes(2);

      // Retrieve the unfinished request's cancellation signal
      const signal = fetchOrders.mock.calls[1][1].signal;

      expect(signal.aborted).toBe(false);

      // Simulate the operator logging out
      await act(async () => {
        mock.emit("SIGNED_OUT", null);
      });

      // Verify cancellation, redirection and removal of orders
      expect(signal.aborted).toBe(true);
      expect(screen.getByTestId("current-path").textContent).toBe("/login");
      expect(screen.queryByText("#order-a")).toBeNull();

      // Simulate a late backend response
      await act(async () => {
        refresh.resolve(Response.json([order]));
      });

      // Ensure refreshing has stopped
      await act(() => vi.advanceTimersByTimeAsync(30_000));

      expect(screen.queryByText("#order-a")).toBeNull();
      expect(fetchOrders).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("loads and refreshes the signed-in vendor queue, and clears it when access ends", async () => {
    const order = {
      id: "order-a",
      reference: "order-001",
      status: "ready_for_pickup",
      receivedAt: new Date().toISOString(),
      items: [{ id: 1, name: "Pie", quantity: 2 }],
      totalCents: 1200,
      currency: "NZD",
    };
    const fetchOrders = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(Response.json([order]))
      .mockResolvedValueOnce(new Response(null, { status: 403 }));
    vi.stubGlobal("fetch", fetchOrders);
    renderApplication(
      createMockClient(createSession()).client,
      "/vendors/17/orders",
    );

    expect((await screen.findByRole("alert")).textContent).toMatch(/refresh/i);
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    const row = await screen.findByRole("link", {
      name: /#order-a.*Ready for Pickup/i,
    });
    expect(screen.getByTestId("current-path").textContent).toBe(
      "/vendors/17/dashboard",
    );
    expect(screen.queryByRole("link", { name: "Orders" })).toBeNull();
    expect(screen.getByText("Daily Sales")).toBeTruthy();
    fireEvent.click(row);
    expect(screen.getByText("Pie")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Collected" }).disabled).toBe(
      false,
    );
    fireEvent.click(screen.getByRole("link", { name: /.+Dashboard$/i }));
    fireEvent.change(screen.getByLabelText("Status"), {
      target: { value: "collected" },
    });
    expect(
      await screen.findByText("No matching orders for this date."),
    ).toBeTruthy();
    expect(screen.queryByText("Pie")).toBeNull();
    fireEvent.change(screen.getByLabelText("Status"), {
      target: { value: "" },
    });
    fireEvent.click(
      await screen.findByRole("link", { name: /#order-a.*Ready for Pickup/i }),
    );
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
      receivedAt: new Date().toISOString(),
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
    fireEvent.click(
      await screen.findByRole("link", {
        name: new RegExp(order.id + ".*Received"),
      }),
    );
    expect(screen.getByText("#" + order.id)).toBeTruthy();
    expect(screen.queryByText("#007")).toBeNull();
    expect(screen.getByRole("button", { name: "Collected" }).disabled).toBe(
      true,
    );
    for (const label of ["Preparing", "Ready for Pickup", "Collected"]) {
      expect(screen.getByText("Pie")).toBeTruthy();
      const action = screen.getByRole("button", { name: label });
      expect(action.disabled).toBe(false);
      fireEvent.click(action);
      await waitFor(() =>
        expect(action.getAttribute("aria-current")).toBe("step"),
      );
    }
    fireEvent.click(screen.getByRole("link", { name: "Dashboard" }));
    expect(
      await screen.findByRole("link", { name: /#.*Collected/ }),
    ).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Status"), {
      target: { value: "collected" },
    });
    fireEvent.click(
      await screen.findByRole("link", {
        name: new RegExp(order.id + ".*Collected"),
      }),
    );
    expect(screen.getByText("Pie")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Collected" }).disabled).toBe(
      true,
    );
    expect(
      fetchOrders.mock.calls
        .filter(([, options]) => options.method === "PATCH")
        .map(([, options]) => JSON.parse(options.body).status),
    ).toEqual(["preparing", "ready_for_pickup", "collected"]);
  });

  it("allows unauthenticated users to access the landing page", async () => {
    const mock = createMockClient();

    renderApplication(mock.client, "/");

    expect(
      await screen.findByRole("link", { name: "Continue as Guest" }),
    ).toBeTruthy();

    expect(screen.getByTestId("current-path").textContent).toBe("/");

    expect(screen.queryByText("Profile")).toBeNull();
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

    expect(screen.queryByText("Profile")).toBeNull();
  });

  it("allows authenticated users to access a protected URL", async () => {
    const mock = createMockClient(createSession());

    renderApplication(mock.client, "/account");

    expect(
      await screen.findByRole("heading", {
        name: "Profile",
      }),
    ).toBeTruthy();

    expect(screen.getByDisplayValue("customer@example.com")).toBeTruthy();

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

    expect(screen.queryByText("Profile")).toBeNull();

    expect(screen.queryByText("Log In")).toBeNull();

    expect(screen.getByTestId("current-path").textContent).toBe("/account");

    await act(async () => {
      resolveSession({
        data: { session: createSession() },
        error: null,
      });
    });

    expect(await screen.findByText("Profile")).toBeTruthy();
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

    expect(screen.queryByText("Profile")).toBeNull();
  });

  it("redirects authenticated users from login to their account", async () => {
    const mock = createMockClient(createSession());

    renderApplication(mock.client, "/login");

    expect(
      await screen.findByRole("heading", {
        name: "Profile",
      }),
    ).toBeTruthy();

    expect(screen.getByTestId("current-path").textContent).toBe("/account");
  });

  it("denies continued access after a signed-out authentication event", async () => {
    const mock = createMockClient(createSession());

    renderApplication(mock.client, "/account");

    await screen.findByText("Profile");

    await act(async () => {
      mock.emit("SIGNED_OUT", null);
    });

    expect(
      await screen.findByRole("heading", {
        name: "Log In",
      }),
    ).toBeTruthy();

    expect(screen.getByTestId("current-path").textContent).toBe("/login");

    expect(screen.queryByText("Profile")).toBeNull();

    expect(screen.queryByDisplayValue("customer@example.com")).toBeNull();
  });
});
