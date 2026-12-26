// @vitest-environment jsdom

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { MemoryRouter, useNavigate } from "react-router";
import { afterAll, afterEach, expect, it, vi } from "vitest";
import App from "../App.jsx";
import { AuthProvider } from "../auth/AuthProvider.jsx";

// OrderStatusPage reads the API base URL during module initialization.
vi.hoisted(() => {
  vi.stubEnv("VITE_API_BASE_URL", "");
});

const firstOrder = "00000000-0000-4000-8000-000000000101";
const secondOrder = "00000000-0000-4000-8000-000000000102";
const statusResponse = (orderId, status) => Response.json({ orderId, status });
const message = "We couldn't load the order status. Please try again.";

function session(token = "fixture-token-a", user = "fixture-customer-a") {
  return {
    access_token: token,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: { id: user, email: user + "@example.test" },
  };
}

function TestNavigation() {
  const navigate = useNavigate();
  return (
    <button onClick={() => navigate("/orders/" + secondOrder)}>
      Open second order
    </button>
  );
}

function renderStatus(
  fetchOrders,
  initialSession = session(),
  path = "/orders/" + firstOrder,
) {
  let listener;
  const client = {
    auth: {
      getSession: vi
        .fn()
        .mockResolvedValue({ data: { session: initialSession }, error: null }),
      onAuthStateChange: vi.fn((callback) => {
        listener = callback;
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      }),
    },
  };
  vi.stubGlobal("fetch", fetchOrders);
  const view = render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider client={client}>
        <App />
        <TestNavigation />
      </AuthProvider>
    </MemoryRouter>,
  );
  return { ...view, emit: (event, next) => act(() => listener(event, next)) };
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

afterAll(() => vi.unstubAllEnvs());

it("asks a visitor to sign in before fetching and then opens the original order", async () => {
  const fetchOrders = vi
    .fn()
    .mockResolvedValue(statusResponse(firstOrder, "received"));
  const view = renderStatus(fetchOrders, null);
  await screen.findByRole("heading", { name: "Log In" });
  expect(fetchOrders).not.toHaveBeenCalled();

  view.emit("SIGNED_IN", session());
  expect(await screen.findByText("Received")).toBeTruthy();
  expect(fetchOrders).toHaveBeenCalledWith("/api/orders/" + firstOrder, {
    headers: { Authorization: "Bearer fixture-token-a" },
    cache: "no-store",
    signal: expect.any(AbortSignal),
  });
});

it("shows only reached stages and marks the current step on refresh and remount", async () => {
  const fetchOrders = vi
    .fn()
    .mockResolvedValueOnce(statusResponse(firstOrder, "received"))
    .mockResolvedValueOnce(statusResponse(firstOrder, "preparing"))
    .mockResolvedValueOnce(statusResponse(firstOrder, "ready_for_pickup"))
    .mockResolvedValueOnce(statusResponse(firstOrder, "collected"));
  const view = renderStatus(fetchOrders);
  const stages = ["Received", "Preparing", "Ready for Pickup", "Collected"];
  for (const [index, label] of stages.entries()) {
    if (label === "Collected") {
      view.unmount();
      renderStatus(fetchOrders);
    } else if (index > 0) {
      fireEvent.click(screen.getByRole("button", { name: "Refresh status" }));
    }
    await screen.findByText(label);
    const timeline = within(screen.getByRole("status"));
    const steps = timeline.getAllByRole("listitem");
    expect(steps).toHaveLength(index + 1);
    steps.forEach((step, position) => {
      expect(within(step).getByText(stages[position])).toBeTruthy();
      expect(step.getAttribute("aria-current")).toBe(
        position === index ? "step" : null,
      );
    });
  }
  expect(fetchOrders).toHaveBeenCalledTimes(4);
  expect(
    fetchOrders.mock.calls.every(([, options]) => options.cache === "no-store"),
  ).toBe(true);
});

it("shows Auckland times only for reached stages, even if later timestamps exist", async () => {
  const timestamps = {
    received: "2026-12-12T09:16:59.661475Z",
    preparing: "2026-12-12T09:40:59.661475Z",
    ready_for_pickup: "2026-12-12T09:50:59.661475Z",
    collected: "2026-12-12T09:55:59.661475Z",
  };
  const response = (status) =>
    Response.json({ orderId: firstOrder, status, timestamps });
  renderStatus(
    vi
      .fn()
      .mockResolvedValueOnce(response("received"))
      .mockResolvedValueOnce(response("collected")),
  );

  await screen.findByText("Received");
  const firstStep = within(screen.getByRole("status")).getByRole("listitem");
  expect(within(firstStep).getByText(/^10:16 pm$/i)).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Refresh status" }));
  await screen.findByText("Collected");
  const steps = within(screen.getByRole("status")).getAllByRole("listitem");
  const expectedTimes = [
    /^10:16 pm$/i,
    /^10:40 pm$/i,
    /^10:50 pm$/i,
    /^10:55 pm$/i,
  ];
  expect(steps).toHaveLength(expectedTimes.length);
  steps.forEach((step, index) => {
    expect(within(step).getByText(expectedTimes[index])).toBeTruthy();
  });
});

it.each([403, 404])(
  "shows the same safe message on HTTP %s",
  async (status) => {
    renderStatus(
      vi
        .fn()
        .mockResolvedValue(
          Response.json({ message: "private upstream detail" }, { status }),
        ),
    );
    expect((await screen.findByRole("alert")).textContent).toBe(
      "We couldn't find that order.",
    );
    expect(screen.queryByText("private upstream detail")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByText(firstOrder)).toBeNull();
  },
);

it.each([
  ["network", () => Promise.reject(new TypeError("private network detail"))],
  ["HTTP", () => Promise.resolve(new Response(null, { status: 503 }))],
  [
    "unknown status",
    () => Promise.resolve(statusResponse(firstOrder, "pending")),
  ],
  [
    "wrong order ID",
    () => Promise.resolve(statusResponse(secondOrder, "collected")),
  ],
])("handles %s failure and can recover", async (reason, failure) => {
  const fetchOrders = vi
    .fn()
    .mockResolvedValueOnce(statusResponse(firstOrder, "received"))
    .mockImplementationOnce(failure)
    .mockResolvedValueOnce(statusResponse(firstOrder, "preparing"));
  renderStatus(fetchOrders);
  await screen.findByText("Received");
  fireEvent.click(screen.getByRole("button", { name: "Refresh status" }));
  const alert = await screen.findByRole("alert");

  if (reason === "network" || reason === "HTTP") {
    expect(alert.textContent).toMatch(/outdated/i);
    expect(screen.getByText("Received")).toBeTruthy();
  } else {
    expect(alert.textContent).toBe(message);
    expect(screen.queryByText("Received")).toBeNull();
  }
  expect(screen.queryByText("Collected")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Refresh status" }));
  expect(await screen.findByText("Preparing")).toBeTruthy();
});

it("times out after ten seconds, aborts the request, and ignores a late response after recovery", async () => {
  vi.useFakeTimers();
  const pending = Promise.withResolvers();
  const fetchOrders = vi
    .fn()
    .mockReturnValueOnce(pending.promise)
    .mockResolvedValueOnce(statusResponse(firstOrder, "preparing"))
    .mockResolvedValueOnce(statusResponse(firstOrder, "ready_for_pickup"));
  await act(async () => renderStatus(fetchOrders));
  const signal = fetchOrders.mock.calls[0][1].signal;
  await act(() => vi.advanceTimersByTimeAsync(9999));
  expect(screen.getByText("Checking order status…")).toBeTruthy();
  expect(signal.aborted).toBe(false);
  await act(() => vi.advanceTimersByTimeAsync(1));
  expect(signal.aborted).toBe(true);
  expect(screen.getByRole("alert").textContent).toBe(message);
  await act(async () =>
    fireEvent.click(screen.getByRole("button", { name: "Refresh status" })),
  );
  await act(async () =>
    pending.resolve(statusResponse(firstOrder, "collected")),
  );
  await act(() => vi.advanceTimersByTimeAsync(9999));

  expect(screen.getByText("Preparing")).toBeTruthy();
  expect(screen.queryByText("Collected")).toBeNull();
  expect(fetchOrders.mock.calls[1][1].signal.aborted).toBe(false);

  // Automatic refresh occurs after 10 seconds
  await act(() => vi.advanceTimersByTimeAsync(1));

  expect(fetchOrders).toHaveBeenCalledTimes(3);
  expect(screen.getByText("Ready for Pickup")).toBeTruthy();
});

it("cancels on order ID, token and identity changes and disregards stale results", async () => {
  const oldOrder = Promise.withResolvers();
  const oldToken = Promise.withResolvers();
  const oldUser = Promise.withResolvers();
  const fetchOrders = vi
    .fn()
    .mockReturnValueOnce(oldOrder.promise)
    .mockReturnValueOnce(oldToken.promise)
    .mockReturnValueOnce(oldUser.promise)
    .mockResolvedValueOnce(new Response(null, { status: 404 }));
  const view = renderStatus(fetchOrders);
  await screen.findByText("Checking order status…");
  fireEvent.click(screen.getByRole("button", { name: "Open second order" }));
  expect(fetchOrders.mock.calls[0][1].signal.aborted).toBe(true);
  expect(fetchOrders.mock.calls[1][0]).toBe("/api/orders/" + secondOrder);
  view.emit("TOKEN_REFRESHED", session("fixture-token-a2"));
  expect(fetchOrders.mock.calls[1][1].signal.aborted).toBe(true);
  expect(fetchOrders.mock.calls[2][1].headers.Authorization).toBe(
    "Bearer fixture-token-a2",
  );
  view.emit("SIGNED_IN", session("fixture-token-b", "fixture-customer-b"));
  expect(fetchOrders.mock.calls[2][1].signal.aborted).toBe(true);
  expect(fetchOrders.mock.calls[3][1].headers.Authorization).toBe(
    "Bearer fixture-token-b",
  );
  await screen.findByRole("alert");
  await act(async () => {
    oldOrder.resolve(statusResponse(firstOrder, "received"));
    oldToken.resolve(statusResponse(secondOrder, "preparing"));
    oldUser.resolve(statusResponse(secondOrder, "collected"));
  });
  expect(screen.getByRole("alert").textContent).toBe(
    "We couldn't find that order.",
  );
  expect(screen.queryByRole("status")).toBeNull();
  expect(screen.queryByText(secondOrder)).toBeNull();
});

it("clears a displayed status when a refreshed session is rejected", async () => {
  const current = Promise.withResolvers();
  const fetchOrders = vi
    .fn()
    .mockResolvedValueOnce(statusResponse(firstOrder, "received"))
    .mockReturnValueOnce(current.promise);
  const view = renderStatus(fetchOrders);
  await screen.findByText("Received");

  view.emit("TOKEN_REFRESHED", session("fixture-token-rejected"));
  expect(screen.queryByText("Received")).toBeNull();
  expect(screen.getByText("Checking order status…")).toBeTruthy();
  await act(async () => current.resolve(new Response(null, { status: 401 })));
  expect(screen.getByRole("alert").textContent).toBe(
    "Your session could not be verified. Please sign in again.",
  );
  expect(screen.queryByRole("status")).toBeNull();
  expect(screen.queryByText(firstOrder)).toBeNull();
});

it("sign-out cancels the outstanding read and clears its timer", async () => {
  vi.useFakeTimers();
  const fetchOrders = vi.fn(() => new Promise(() => {}));
  let view;
  await act(async () => {
    view = renderStatus(fetchOrders);
  });
  const signal = fetchOrders.mock.calls[0][1].signal;
  view.emit("SIGNED_OUT", null);
  expect(signal.aborted).toBe(true);
  expect(screen.getByRole("heading", { name: "Log In" })).toBeTruthy();
  await act(() => vi.advanceTimersByTimeAsync(10000));
  expect(screen.queryByRole("alert")).toBeNull();
  expect(fetchOrders).toHaveBeenCalledOnce();
});
it("updates automatically and stops polling after collection", async () => {
  vi.useFakeTimers();

  // Simulate the operator advancing an order
  const request = vi
    .fn()
    .mockResolvedValueOnce(statusResponse(firstOrder, "preparing"))
    .mockResolvedValueOnce(statusResponse(firstOrder, "ready_for_pickup"))
    .mockResolvedValueOnce(statusResponse(firstOrder, "collected"));

  // Customer opens their order
  await act(async () => {
    renderStatus(request);
  });

  expect(screen.getByText("Preparing")).toBeTruthy();

  // No refresh before 10 seconds
  await act(() => vi.advanceTimersByTimeAsync(9_999));
  expect(request).toHaveBeenCalledTimes(1);

  // Automatic refresh after 10 seconds
  await act(() => vi.advanceTimersByTimeAsync(1));
  expect(screen.getByText("Ready for Pickup")).toBeTruthy();

  // Next automatic refresh
  await act(() => vi.advanceTimersByTimeAsync(10_000));
  expect(screen.getByText("Collected")).toBeTruthy();

  // Collected orders should stop refreshing
  await act(() => vi.advanceTimersByTimeAsync(30_000));
  expect(request).toHaveBeenCalledTimes(3);
});
