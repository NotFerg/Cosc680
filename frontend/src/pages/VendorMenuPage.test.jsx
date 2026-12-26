// @vitest-environment jsdom

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes } from "react-router";
import { afterEach, expect, it, vi } from "vitest";
import { AuthProvider } from "../auth/AuthProvider.jsx";
import { CartProvider } from "../cart/CartProvider.jsx";
import VendorMenuPage from "./VendorMenuPage.jsx";

const central = {
  id: 101,
  name: "Central Truck",
  status: "open",
  location_label: "328 Tuam St",
};
const harbour = {
  id: 102,
  name: "Harbour Truck",
  status: "closed",
  estimatedWaitMinutes: 0,
};
const centralMenu = [{ item_no: 1, name: "Central pizza", price_nzd: 12 }];
const harbourMenu = [{ item_no: 1, name: "Harbour burger", price_nzd: 14 }];

function renderPublicMenu(respond) {
  vi.stubEnv("VITE_API_BASE_URL", "");
  const fetch = vi.fn(async (url, options) => {
    expect(options.cache).toBe("no-store");
    const { vendorId, kind } = url.match(
      /^\/api\/vendors\/(?<vendorId>\d+)(?:\/(?<kind>menu))?$/,
    ).groups;
    return respond(Number(vendorId), kind ?? "detail", options.signal);
  });
  vi.stubGlobal("fetch", fetch);
  render(
    <MemoryRouter initialEntries={["/vendors/101/menu"]}>
      <AuthProvider client={null}>
        <CartProvider>
          <Link to='/vendors/102/menu'>Other vendor</Link>
          <Routes>
            <Route
              path='/vendors/:vendorId/menu'
              element={<VendorMenuPage />}
            />
          </Routes>
        </CartProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
  return fetch;
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const unavailableWait = /Estimated wait time unavailable/;

it.each([
  [12, "~12 minutes Wait Time"],
  [1, "~1 minute Wait Time"],
  [0, "~0 minutes Wait Time"],
  [null, unavailableWait],
  [undefined, unavailableWait],
  [-2, unavailableWait],
  [1.5, unavailableWait],
  ["0", unavailableWait],
])(
  "renders a public menu and represents estimate %s safely",
  async (estimate, label) => {
    renderPublicMenu((_id, kind) =>
      Response.json(
        kind === "menu"
          ? centralMenu
          : { ...central, estimatedWaitMinutes: estimate },
      ),
    );

    expect(
      await screen.findByRole("heading", { name: central.name, level: 1 }),
    ).toBeTruthy();
    expect(screen.getByText("Open")).toBeTruthy();
    expect(screen.getByText(label)).toBeTruthy();
    expect(screen.getByText(central.location_label)).toBeTruthy();
    expect(
      await screen.findByRole("heading", { name: "Central pizza" }),
    ).toBeTruthy();
  },
);

it.each([
  ["HTTP failure", () => new Response(null, { status: 503 })],
  [
    "network failure",
    () => {
      throw new TypeError("Network failure");
    },
  ],
  ["malformed JSON", () => new Response("invalid JSON")],
  ["wrong vendor", () => Response.json(harbour)],
])(
  "keeps browsing available during a temporary detail %s",
  async (_scenario, failure) => {
    renderPublicMenu((_id, kind) =>
      kind === "menu" ? Response.json(centralMenu) : failure(),
    );

    expect(
      await screen.findByText("Could not load vendor details."),
    ).toBeTruthy();
    expect(screen.getByText(unavailableWait)).toBeTruthy();
    expect(
      await screen.findByRole("heading", { name: "Central pizza" }),
    ).toBeTruthy();
    expect(
      screen.queryByRole("heading", { name: "Vendor unavailable" }),
    ).toBeNull();
    expect(screen.queryByRole("heading", { name: harbour.name })).toBeNull();
  },
);

it.each(["detail", "menu"])(
  "clears previously rendered vendor content when %s returns 404",
  async (missing) => {
    let releaseMissing;
    const pending = new Promise((resolve) => {
      releaseMissing = resolve;
    });
    const fetch = renderPublicMenu((_id, kind) =>
      kind === missing
        ? pending
        : Response.json(kind === "menu" ? centralMenu : central),
    );

    const existing = missing === "detail" ? "Central pizza" : central.name;
    expect(await screen.findByRole("heading", { name: existing })).toBeTruthy();
    releaseMissing(new Response(null, { status: 404 }));

    expect(
      await screen.findByRole("heading", { name: "Vendor unavailable" }),
    ).toBeTruthy();
    expect(screen.queryByRole("heading", { name: existing })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Menu" })).toBeNull();
    expect(fetch.mock.calls.every(([, { signal }]) => signal.aborted)).toBe(
      true,
    );
  },
);

it("retains a confirmed vendor heading if only the menu fails temporarily", async () => {
  renderPublicMenu((_id, kind) =>
    kind === "detail"
      ? Response.json(central)
      : new Response(null, { status: 503 }),
  );
  expect(
    await screen.findByText("Could not load this menu. Please try again."),
  ).toBeTruthy();
  expect(
    await screen.findByRole("heading", { name: central.name, level: 1 }),
  ).toBeTruthy();
});

it("aborts pending requests and ignores old menu and not-found responses after navigation", async () => {
  const finish = {};
  const signals = [];
  renderPublicMenu((id, kind, signal) => {
    if (id === harbour.id)
      return Response.json(kind === "menu" ? harbourMenu : harbour);
    signals.push(signal);
    return new Promise((resolve) => {
      finish[kind] = resolve;
    });
  });

  fireEvent.click(screen.getByRole("link", { name: "Other vendor" }));
  expect(
    await screen.findByRole("heading", { name: harbour.name, level: 1 }),
  ).toBeTruthy();
  expect(
    await screen.findByRole("heading", { name: "Harbour burger" }),
  ).toBeTruthy();
  expect(screen.getByText("~0 minutes Wait Time")).toBeTruthy();
  expect(signals).toHaveLength(2);
  expect(signals.every((signal) => signal.aborted)).toBe(true);

  await act(async () => {
    finish.detail(new Response(null, { status: 404 }));
    finish.menu(Response.json(centralMenu));
  });
  expect(
    screen.getByRole("heading", { name: harbour.name, level: 1 }),
  ).toBeTruthy();
  expect(screen.queryByRole("heading", { name: "Central pizza" })).toBeNull();
  expect(
    screen.queryByRole("heading", { name: "Vendor unavailable" }),
  ).toBeNull();
});

it("refreshes the vendor status after 30 seconds and loads the menu once", async () => {
  vi.useFakeTimers();

  // Vendor is initially open, then closes
  const details = vi
    .fn()
    .mockResolvedValueOnce(Response.json(central))
    .mockResolvedValueOnce(Response.json({ ...central, status: "closed" }));

  const menu = vi.fn(() => Response.json(centralMenu));

  // Simulate separate menu and vendor detail requests
  await act(async () => {
    renderPublicMenu((_id, kind) => (kind === "menu" ? menu() : details()));
  });

  expect(screen.getByText("Open")).toBeTruthy();

  // No refresh before 30 seconds
  await act(() => vi.advanceTimersByTimeAsync(29_999));

  expect(details).toHaveBeenCalledTimes(1);

  // Trigger automatic refresh
  await act(() => vi.advanceTimersByTimeAsync(1));

  expect(details).toHaveBeenCalledTimes(2);
  expect(screen.getByText("Closed")).toBeTruthy();

  // Menu items should only be fetched once
  expect(menu).toHaveBeenCalledTimes(1);
});

it("keeps the last status and menu during an outage, then recovers", async () => {
  vi.useFakeTimers();

  const details = vi
    .fn()
    .mockResolvedValueOnce(Response.json(central))
    .mockRejectedValueOnce(new Error("Offline"))
    .mockResolvedValueOnce(Response.json({ ...central, status: "sold_out" }));

  await act(async () => {
    renderPublicMenu((_id, kind) =>
      kind === "menu" ? Response.json(centralMenu) : details(),
    );
  });

  // First automatic refresh fails
  await act(() => vi.advanceTimersByTimeAsync(30_000));

  // Keep previously loaded information
  expect(screen.getByText("Open")).toBeTruthy();
  expect(screen.getByText("Central pizza")).toBeTruthy();

  // Warn the customer
  expect(screen.getByRole("alert").textContent).toMatch(/outdated/i);

  // Next automatic refresh succeeds
  await act(() => vi.advanceTimersByTimeAsync(30_000));

  // Update status and remove warning
  expect(screen.getByText("Sold Out")).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
});
