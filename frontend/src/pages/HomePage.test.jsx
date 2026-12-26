// @vitest-environment jsdom

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, expect, it, vi } from "vitest";
import { HomePage } from "./HomePage.jsx";

// The customer is closest to Flame5 BBQ. Market Truck is closest to Flame5.
const customer = { latitude: -43.51, longitude: 172.63 };
const vendors = [
  { id: 1, name: "Flame5 BBQ", status: "sold_out", location: customer },
  {
    id: 2,
    name: "Market Truck",
    status: "closed",
    location: { latitude: -43.549, longitude: 172.63 },
  },
  {
    id: 3,
    name: "Flame5",
    status: "open",
    location: { latitude: -43.55, longitude: 172.63 },
  },
];

async function renderHome(trucks = vendors) {
  vi.stubEnv("VITE_API_BASE_URL", "");
  vi.stubGlobal("navigator", {
    geolocation: {
      getCurrentPosition: (success) => success({ coords: customer }),
    },
  });
  const fetchMock = vi.fn(async (url) => {
    if (url === "/api/vendors/map") return Response.json(trucks);
    if (url === "/api/vendors") {
      return Response.json(
        trucks.map(({ id, name }) => ({
          id,
          name,
          imageUrl: `/images/${id}.jpg`,
        })),
      );
    }
    throw new Error(`Unexpected request to ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  // Allow React to finish rendering and loading vendor data
  await act(async () => {
    render(
      <MemoryRouter initialEntries={["/home"]}>
        <HomePage />
      </MemoryRouter>,
    );
  });

  expect(screen.getByRole("button", { name: /^Flame5 BBQ, / })).toBeTruthy();
  return fetchMock;
}

// The same vendor can have a card in two sections as well as a pin on the map.
function cards(title) {
  const heading = screen.getByRole("heading", { name: title });
  return within(heading.closest("section")).getAllByRole("link");
}

function cardNames(title) {
  return cards(title).map((link) => link.textContent);
}

function search(value) {
  const input = screen.getByRole("searchbox", { name: "Search food trucks" });
  fireEvent.change(input, { target: { value } });
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("shows the sole open vendor in For You even when it comes after two unavailable vendors", async () => {
  await renderHome();

  const recommendations = cards("For You");
  expect(recommendations).toHaveLength(1);
  expect(recommendations[0].textContent).toBe("Flame5");
  expect(recommendations[0].getAttribute("href")).toBe("/vendors/3/menu");
  expect(recommendations[0].querySelector("img").getAttribute("src")).toBe(
    "/images/3.jpg",
  );
  expect(cardNames("Nearby")).toEqual(["Flame5 BBQ", "Market Truck"]);
  expect(
    screen.getByRole("button", { name: "Flame5 BBQ, Sold Out" }),
  ).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Market Truck, Closed" }),
  ).toBeTruthy();
});

it("limits For You to two cards when three vendors are open", async () => {
  await renderHome(vendors.map((vendor) => ({ ...vendor, status: "open" })));
  expect(cards("For You")).toHaveLength(2);
});

it("hides For You when no vendor is open and keeps Nearby available", async () => {
  await renderHome(vendors.map((vendor) => ({ ...vendor, status: null })));
  expect(screen.queryByRole("heading", { name: "For You" })).toBeNull();
  expect(cards("Nearby")).toHaveLength(2);
});

it("filters pins as the customer types and restores the original sections when cleared", async () => {
  const fetchMock = await renderHome();
  const requestsBeforeSearch = fetchMock.mock.calls.length;
  search("fla");
  expect(cards("Search Results")).toHaveLength(2);
  expect(screen.queryByRole("heading", { name: "For You" })).toBeNull();
  expect(screen.queryByRole("heading", { name: "Nearby" })).toBeNull();
  expect(
    screen.queryByRole("button", { name: "Market Truck, Closed" }),
  ).toBeNull();
  expect(
    screen.getByRole("button", { name: "Flame5 BBQ, Sold Out" }),
  ).toBeTruthy();
  expect(screen.getByRole("button", { name: "Flame5, Open" })).toBeTruthy();

  search("unmatched");
  expect(screen.getByText(/No food trucks match/)).toBeTruthy();
  expect(screen.queryByRole("heading", { name: "Search Results" })).toBeNull();
  expect(screen.queryByRole("button", { name: /Flame5/ })).toBeNull();

  search("");
  expect(cards("For You")).toHaveLength(1);
  expect(cards("Nearby")).toHaveLength(2);
  expect(
    screen.getByRole("button", { name: "Market Truck, Closed" }),
  ).toBeTruthy();
  expect(fetchMock).toHaveBeenCalledTimes(requestsBeforeSearch);
});

it("puts an exact match first, shows its nearest neighbour and keeps only its pin", async () => {
  await renderHome();
  search("  FLAME5  ");

  expect(cardNames("Search Results")).toEqual(["Flame5", "Flame5 BBQ"]);
  expect(cardNames("Near Flame5")).toEqual(["Flame5", "Market Truck"]);
  expect(screen.getByRole("button", { name: "Flame5, Open" })).toBeTruthy();
  expect(
    screen.queryByRole("button", { name: "Flame5 BBQ, Sold Out" }),
  ).toBeNull();
  expect(
    screen.queryByRole("button", { name: "Market Truck, Closed" }),
  ).toBeNull();
});

it("updates For You and map pins when a truck closes", async () => {
  vi.useFakeTimers();

  const request = await renderHome();

  // Flame5 is initially open
  expect(cardNames("For You")).toEqual(["Flame5"]);

  // Simulate the operator closing Flame5
  const closed = vendors.map((v) =>
    v.id === 3 ? { ...v, status: "closed" } : v,
  );

  request.mockResolvedValueOnce(Response.json(closed));

  // Vendor should still appear before the refresh interval
  await act(() => vi.advanceTimersByTimeAsync(29_999));

  expect(cardNames("For You")).toEqual(["Flame5"]);

  // Trigger automatic refresh
  await act(() => vi.advanceTimersByTimeAsync(1));

  // No open vendors remain
  expect(screen.queryByRole("heading", { name: "For You" })).toBeNull();

  // The map should reflect the updated status
  expect(screen.getByRole("button", { name: "Flame5, Closed" })).toBeTruthy();
});
