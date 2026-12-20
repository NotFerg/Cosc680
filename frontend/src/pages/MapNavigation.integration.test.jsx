// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Map as LeafletMap } from "leaflet";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, expect, it, vi } from "vitest";
import App from "../App.jsx";
import { AuthProvider } from "../auth/AuthProvider.jsx";

const vendors = [
  {
    id: 101,
    name: "Central Truck",
    location: { latitude: -43.53, longitude: 172.61, label: "Harbour site" },
    status: "open",
    statusLabel: "Open",
    statusSymbol: "✓",
    statusClass: "open",
    menuItem: "Central taco",
  },
  {
    id: 102,
    name: "Harbour Truck",
    location: { latitude: -43.6, longitude: 172.72, label: "Central site" },
    status: "closed",
    statusLabel: "Closed",
    statusSymbol: "×",
    statusClass: "closed",
    menuItem: "Harbour burger",
  },
  {
    id: 103,
    name: "Park Truck",
    location: { latitude: -43.54, longitude: 172.62 },
    status: "sold_out",
    statusLabel: "Sold Out",
    statusSymbol: "−",
    statusClass: "sold-out",
    menuItem: "Park dumplings",
  },
  {
    id: 104,
    name: "Square Truck",
    location: { latitude: -43.55, longitude: 172.63 },
    status: null,
    statusLabel: "Status unavailable",
    statusSymbol: "?",
    statusClass: "unavailable",
    menuItem: "Square pizza",
  },
  {
    id: 105,
    name: "Riverside Truck",
    location: { latitude: -43.56, longitude: 172.64 },
    statusLabel: "Status unavailable",
    statusSymbol: "?",
    statusClass: "unavailable",
    menuItem: "Riverside noodles",
  },
  {
    id: 106,
    name: "Market Truck",
    location: { latitude: -43.57, longitude: 172.65 },
    status: "constructor",
    statusLabel: "Status unavailable",
    statusSymbol: "?",
    statusClass: "unavailable",
    menuItem: "Market wrap",
  },
];

function CurrentPath() {
  return <div data-testid="current-path">{useLocation().pathname}</div>;
}

async function renderMap(firstResponse, listedVendors = vendors) {
  vi.stubEnv("VITE_API_BASE_URL", "");
  const fetchMock = vi.fn(async (url) => {
    if (url === "/api/vendors/map") {
      return Response.json(listedVendors.map(({ id, name, location, status }) => ({ id, name, location, status })));
    }
    const details = listedVendors.find(({ id }) => url === `/api/vendors/${id}`);
    if (details) {
      const { id, name, status, location } = details;
      return Response.json({ id, name, status, location_label: location.label, estimatedWaitMinutes: null });
    }
    const vendor = listedVendors.find(({ id }) => url === `/api/vendors/${id}/menu`);
    return vendor
      ? Response.json([{ item_no: 1, name: vendor.menuItem, price_nzd: 12 }])
      : new Response(null, { status: 404 });
  });
  if (firstResponse) fetchMock.mockResolvedValueOnce(firstResponse);
  vi.stubGlobal("fetch", fetchMock);

  await act(async () => {
    render(
      <MemoryRouter initialEntries={["/map"]}>
        <AuthProvider client={null}>
          <App />
          <CurrentPath />
        </AuthProvider>
      </MemoryRouter>,
    );
    // Settle the lazy route before starting queries for fixture data in its DOM.
    await import("./MapPage.jsx");
  });
  return fetchMock;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("shows distinct marker and legend symbols with text for vendors in different states", async () => {
  await renderMap();
  const legend = await screen.findByRole("list", { name: "Food truck status legend" });
  const legendItems = within(legend).getAllByRole("listitem");
  expect(legendItems.map(item => item.textContent.trim())).toEqual([
    "✓Open", "×Closed", "−Sold Out", "?Status unavailable",
  ]);
  for (const { name, statusLabel, statusSymbol, statusClass } of vendors) {
    const marker = await screen.findByRole("button", { name: `${name}, ${statusLabel}` });
    expect(marker.classList.contains(`food-truck-status-${statusClass}`)).toBe(true);
    expect(within(marker).getByText(statusSymbol).getAttribute("aria-hidden")).toBe("true");
  }
});

it.each(vendors)(
  "shows $statusLabel for $name and opens the matching public menu",
  async ({ id, name, statusLabel, menuItem }) => {
    const fetchMock = await renderMap();
    const marker = await screen.findByRole("button", { name: `${name}, ${statusLabel}` });
    expect(screen.queryByRole("link", { name: "View Menu" })).toBeNull();
    fireEvent.click(marker);

    const map = screen.getByRole("region", { name: "Food truck map" });
    expect(within(map).getByText(name)).toBeTruthy();
    expect(within(map).getByText(statusLabel)).toBeTruthy();
    const link = within(map).getByRole("link", { name: "View Menu" });
    expect(link.getAttribute("href")).toBe(`/vendors/${id}/menu`);
    await act(async () => { fireEvent.click(link); });

    expect(await screen.findByRole("heading", { name: menuItem })).toBeTruthy();
    expect(await screen.findByRole("heading", { name, level: 1 })).toBeTruthy();
    expect(screen.getByText(statusLabel)).toBeTruthy();
    expect(screen.getByText(/Estimated wait time unavailable/)).toBeTruthy();
    expect(screen.getByTestId("current-path").textContent).toBe(`/vendors/${id}/menu`);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "/api/vendors/map",
      `/api/vendors/${id}`,
      `/api/vendors/${id}/menu`,
    ]);
  },
);

it("opens the Leaflet popup with Enter on a focused marker", async () => {
  await renderMap();
  const marker = await screen.findByRole("button", { name: "Central Truck, Open" });
  marker.focus();
  expect(document.activeElement).toBe(marker);
  fireEvent.keyPress(marker, { key: "Enter", charCode: 13, keyCode: 13 });

  expect(screen.getByRole("link", { name: "View Menu" }).getAttribute("href")).toBe("/vendors/101/menu");
});

it("preserves the Leaflet instance, centre, zoom and controls when retrying vendor data", async () => {
  const setView = vi.spyOn(LeafletMap.prototype, "setView");
  await renderMap(new Response(null, { status: 503 }));
  const retry = await screen.findByRole("button", { name: "Try again" });
  const map = setView.mock.contexts[0];
  const container = map.getContainer();
  const zoomControl = screen.getByRole("button", { name: "Zoom in" });
  const centre = [-43.54, 172.62];
  act(() => map.setView(centre, 14, { animate: false }));

  await act(async () => { fireEvent.click(retry); });
  expect(await screen.findByRole("button", { name: "Central Truck, Open" })).toBeTruthy();
  expect(map.getContainer()).toBe(container);
  expect(document.body.contains(container)).toBe(true);
  expect(screen.getByRole("button", { name: "Zoom in" })).toBe(zoomControl);
  expect(map.getCenter().equals(centre)).toBe(true);
  expect(map.getZoom()).toBe(14);
});

it("places the moved truck at its newly loaded coordinates and opens its vendor ID and saved label", async () => {
  const setView = vi.spyOn(LeafletMap.prototype, "setView");
  const moved = { ...vendors[0], location: { latitude: -43.519, longitude: 172.651, label: "New site" } };
  await renderMap(undefined, [moved, vendors[1]]);
  const marker = await screen.findByRole("button", { name: "Central Truck, Open" });
  const leaflet = setView.mock.contexts[0];
  let movedMarker;
  leaflet.eachLayer(layer => {
    if (layer.options.title === moved.name) movedMarker = layer;
  });
  expect(movedMarker.getLatLng().equals([moved.location.latitude, moved.location.longitude])).toBe(true);
  fireEvent.click(marker);
  const menu = screen.getByRole("link", { name: "View Menu" });
  expect(menu.getAttribute("href")).toBe("/vendors/101/menu");
  await act(async () => { fireEvent.click(menu); });
  expect(await screen.findByText("New site")).toBeTruthy();
  expect(screen.getByRole("heading", { name: moved.menuItem })).toBeTruthy();
});
