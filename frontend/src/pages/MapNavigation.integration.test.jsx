// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, expect, it, vi } from "vitest";
import App from "../App.jsx";
import { AuthProvider } from "../auth/AuthProvider.jsx";

const vendors = [
  {
    id: 101,
    name: "Central Truck",
    location: { latitude: -43.53, longitude: 172.61, label: "Harbour site" },
    menuItem: "Central taco",
  },
  {
    id: 102,
    name: "Harbour Truck",
    location: { latitude: -43.6, longitude: 172.72, label: "Central site" },
    menuItem: "Harbour burger",
  },
];

function CurrentPath() {
  return <div data-testid="current-path">{useLocation().pathname}</div>;
}

function renderMap() {
  vi.stubEnv("VITE_API_BASE_URL", "");
  const fetchMock = vi.fn(async (url) => {
    if (url === "/api/vendors/map") {
      return Response.json(vendors.map(({ id, name, location }) => ({ id, name, location })));
    }
    const vendor = vendors.find(({ id }) => url === `/api/vendors/${id}/menu`);
    return vendor
      ? Response.json([{ item_no: 1, name: vendor.menuItem, price_nzd: 12 }])
      : new Response(null, { status: 404 });
  });
  vi.stubGlobal("fetch", fetchMock);

  render(
    <MemoryRouter initialEntries={["/map"]}>
      <AuthProvider client={null}>
        <App />
        <CurrentPath />
      </AuthProvider>
    </MemoryRouter>,
  );
  return fetchMock;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it.each(vendors)("opens the matching public menu from the $name marker", async ({ id, name, menuItem }) => {
  const fetchMock = renderMap();
  const marker = await screen.findByRole("button", { name });
  expect(screen.queryByRole("link", { name: "View Menu" })).toBeNull();
  fireEvent.click(marker);

  const map = screen.getByRole("region", { name: "Food truck map" });
  expect(within(map).getByText(name)).toBeTruthy();
  const link = within(map).getByRole("link", { name: "View Menu" });
  expect(link.getAttribute("href")).toBe(`/vendors/${id}/menu`);
  fireEvent.click(link);

  expect(await screen.findByRole("heading", { name: menuItem })).toBeTruthy();
  expect(screen.getByTestId("current-path").textContent).toBe(`/vendors/${id}/menu`);
  expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
    "/api/vendors/map",
    `/api/vendors/${id}/menu`,
  ]);
});

it("opens the Leaflet popup with Enter on a focused marker", async () => {
  renderMap();
  const marker = await screen.findByRole("button", { name: "Central Truck" });
  marker.focus();
  expect(document.activeElement).toBe(marker);
  fireEvent.keyPress(marker, { key: "Enter", charCode: 13, keyCode: 13 });

  expect(screen.getByRole("link", { name: "View Menu" }).getAttribute("href")).toBe("/vendors/101/menu");
});
