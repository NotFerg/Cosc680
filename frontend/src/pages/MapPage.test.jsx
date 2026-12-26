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
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "../App.jsx";
import { AuthProvider } from "../auth/AuthProvider.jsx";
import MapPage from "./MapPage.jsx";

vi.mock("leaflet", () => ({
  divIcon: () => ({}),
  DomEvent: {
    disableClickPropagation: () => {},
    disableScrollPropagation: () => {},
  },
}));

vi.mock("react-leaflet", () => ({
  MapContainer: ({ center, zoom, keyboard, zoomControl, children }) => (
    <div
      data-testid='leaflet-map'
      data-center={center.join(",")}
      data-zoom={zoom}
      data-keyboard={keyboard}
      data-zoom-control={zoomControl}
    >
      {children}
    </div>
  ),
  TileLayer: ({ url, attribution }) => (
    <span data-testid='tile-layer' data-url={url}>
      {attribution}
    </span>
  ),
  Marker: ({ title, position }) => (
    <img alt={title} data-position={position.join(",")} />
  ),
  Popup: ({ children }) => children,
  CircleMarker: () => null,
  useMap: () => ({
    on: () => {},
    off: () => {},
    locate: () => {},
    stopLocate: () => {},
    setView: () => {},
    getZoom: () => 13,
    getMinZoom: () => 0,
    getMaxZoom: () => 19,
    zoomIn: () => {},
    zoomOut: () => {},
  }),
}));

const vendors = [
  {
    id: 101,
    name: "Central Truck",
    location: { latitude: -43.53, longitude: 172.61, label: null },
    status: null,
  },
  {
    id: 102,
    name: "Harbour Truck",
    location: { latitude: -43.6, longitude: 172.72, label: "Fixture location" },
    status: "closed",
  },
];

function renderMap(page = <App />) {
  return render(
    <MemoryRouter initialEntries={["/map"]}>
      <AuthProvider client={null}>{page}</AuthProvider>
    </MemoryRouter>,
  );
}

function mapMarkers() {
  return within(screen.getByTestId("leaflet-map")).queryAllByRole("img");
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("the public food truck map", () => {
  it("lets guests reach the map through the public home page", async () => {
    // Home loads both the vendor directory and the map when the guest arrives.
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json([])),
    );
    vi.stubGlobal("navigator", {
      geolocation: { getCurrentPosition: vi.fn() },
    });
    render(
      <MemoryRouter>
        <AuthProvider client={null}>
          <App />
        </AuthProvider>
      </MemoryRouter>,
    );
    const guest = screen.getByRole("link", { name: "Continue as Guest" });
    expect(guest.getAttribute("href")).toBe("/home");
    fireEvent.click(guest);
    expect(await screen.findByRole("heading", { name: "Home" })).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Home" }).getAttribute("href"),
    ).toBe("/home");
    expect(
      screen.getByRole("link", { name: "View map" }).getAttribute("href"),
    ).toBe("/map");
    expect(
      screen.getByRole("link", { name: "Browse vendors" }).getAttribute("href"),
    ).toBe("/vendors");
    expect(screen.queryByRole("link", { name: /Cart/ })).toBeNull();
    await screen.findByText("No food truck locations are available right now.");
  });

  it("opens in Christchurch without authentication or a geolocation request", async () => {
    const getCurrentPosition = vi.fn();
    vi.stubGlobal("navigator", { geolocation: { getCurrentPosition } });
    vi.stubEnv("VITE_API_BASE_URL", "");
    const fetchMock = vi.fn().mockResolvedValue(Response.json([]));
    vi.stubGlobal("fetch", fetchMock);

    renderMap();

    expect(await screen.findByRole("heading", { name: "Map" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Food truck map" })).toBeTruthy();
    expect(screen.getByTestId("leaflet-map").dataset).toMatchObject({
      center: "-43.5321,172.6362",
      zoom: "13",
      keyboard: "true",
      zoomControl: "false",
    });
    expect(screen.getByTestId("tile-layer").dataset.url).toBe(
      "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    );
    expect(screen.getByText(/OpenStreetMap/)).toBeTruthy();
    expect(getCurrentPosition).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledWith("/api/vendors/map", {
      signal: expect.any(AbortSignal),
    });
    await screen.findByText("No food truck locations are available right now.");
    expect(mapMarkers()).toHaveLength(0);
    expect(
      screen.queryByRole("list", { name: "Food truck status legend" }),
    ).toBeNull();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("keeps the map visible while the vendor response is pending", async () => {
    const pending = Promise.withResolvers();
    vi.stubGlobal(
      "fetch",
      vi.fn(() => pending.promise),
    );
    renderMap();

    await screen.findByText("Loading food trucks…");
    const map = screen.getByTestId("leaflet-map");
    expect(mapMarkers()).toHaveLength(0);
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();

    pending.resolve(Response.json([]));
    await screen.findByText("No food truck locations are available right now.");
    expect(screen.getByTestId("leaflet-map")).toBe(map);
  });

  it("renders the named markers at the saved coordinates even when status is missing or closed", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "https://api.example.test/");
    const fetchMock = vi.fn().mockResolvedValue(Response.json(vendors));
    vi.stubGlobal("fetch", fetchMock);
    renderMap();

    expect(
      (await screen.findByRole("img", { name: "Central Truck" })).dataset
        .position,
    ).toBe("-43.53,172.61");
    expect(
      screen.getByRole("img", { name: "Harbour Truck" }).dataset.position,
    ).toBe("-43.6,172.72");
    expect(mapMarkers()).toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.example.test/api/vendors/map",
      {
        signal: expect.any(AbortSignal),
      },
    );
  });

  it.each([
    [
      "HTTP failure",
      () => Promise.resolve(new Response(null, { status: 500 })),
    ],
    ["network failure", () => Promise.reject(new TypeError("Failed to fetch"))],
    [
      "malformed JSON",
      () => Promise.resolve(new Response("{invalid", { status: 200 })),
    ],
    ["non-array payload", () => Promise.resolve(Response.json({ vendors }))],
    [
      "only unusable records",
      () =>
        Promise.resolve(
          Response.json([{ id: 101, name: "Truck", location: null }]),
        ),
    ],
  ])(
    "keeps the map and shows no substitute markers on %s",
    async (_reason, fetchFixture) => {
      vi.stubGlobal("fetch", vi.fn(fetchFixture));
      renderMap();

      await screen.findByText("Could not load food truck locations.");
      expect(
        screen.getByRole("region", { name: "Food truck map" }),
      ).toBeTruthy();
      expect(mapMarkers()).toHaveLength(0);
      expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
      expect(
        screen.queryByText("No food truck locations are available right now."),
      ).toBeNull();
    },
  );

  it("keeps valid markers in a mixed response", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          Response.json([
            null,
            { ...vendors[0], location: { latitude: 91, longitude: 0 } },
            vendors[0],
            { ...vendors[1], id: -1 },
            { ...vendors[1], id: 2147483648 },
            { ...vendors[1], name: " " },
            { ...vendors[1], status: "unknown" },
          ]),
        ),
    );
    renderMap();

    expect(
      (await screen.findByRole("img", { name: "Central Truck" })).dataset
        .position,
    ).toBe("-43.53,172.61");
    expect(
      screen.getByRole("img", { name: "Harbour Truck" }).dataset.position,
    ).toBe("-43.6,172.72");
    expect(mapMarkers()).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("retries without replacing the map, including after a repeated failure", async () => {
    const pending = Promise.withResolvers();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 500 }))
      .mockReturnValueOnce(pending.promise)
      .mockResolvedValueOnce(Response.json(vendors));
    vi.stubGlobal("fetch", fetchMock);
    renderMap();

    const retry = await screen.findByRole("button", { name: "Try again" });
    const map = screen.getByTestId("leaflet-map");
    act(() => {
      fireEvent.click(retry);
      fireEvent.click(retry);
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(document.activeElement).toBe(screen.getByRole("status"));
    expect(screen.getByRole("status").textContent).toBe("Loading food trucks…");
    expect(screen.getByTestId("leaflet-map")).toBe(map);

    pending.reject(new TypeError("Failed to fetch"));
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(
      await screen.findByRole("img", { name: "Central Truck" }),
    ).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(screen.getByRole("status").textContent).toBe(
      "Food truck locations loaded.",
    );
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(screen.getByTestId("leaflet-map")).toBe(map);
  });

  it("times out at ten seconds and ignores a late response after recovery", async () => {
    vi.useFakeTimers();
    const slow = Promise.withResolvers();
    const fetchMock = vi
      .fn()
      .mockReturnValueOnce(slow.promise)
      .mockResolvedValueOnce(Response.json(vendors));
    vi.stubGlobal("fetch", fetchMock);
    renderMap(<MapPage />);
    const initialSignal = fetchMock.mock.calls[0][1].signal;

    await act(() => vi.advanceTimersByTimeAsync(9999));
    expect(screen.getByRole("status").textContent).toBe("Loading food trucks…");
    expect(initialSignal.aborted).toBe(false);
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(initialSignal.aborted).toBe(true);
    expect(screen.getByRole("status").textContent).toBe(
      "Could not load food truck locations.",
    );

    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Try again" })),
    );
    expect(screen.getByRole("img", { name: "Central Truck" })).toBeTruthy();
    await act(async () => slow.resolve(Response.json([])));
    await act(() => vi.advanceTimersByTimeAsync(10_000));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][1].signal.aborted).toBe(false);
    expect(mapMarkers()).toHaveLength(2);
    expect(screen.getByRole("status").textContent).toBe(
      "Food truck locations loaded.",
    );
  });

  it("aborts the in-flight request when leaving the page", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(() => new Promise(() => {}));
    vi.stubGlobal("fetch", fetchMock);
    const { unmount } = renderMap(<MapPage />);
    expect(fetchMock).toHaveBeenCalledOnce();
    const { signal } = fetchMock.mock.calls[0][1];

    expect(signal.aborted).toBe(false);
    unmount();
    expect(signal.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });
});

it("keeps pins on a failed refresh and recovers automatically", async () => {
  vi.useFakeTimers();

  const request = vi
    .fn()
    .mockResolvedValueOnce(Response.json(vendors))
    .mockRejectedValueOnce(new Error("Offline"))
    .mockResolvedValueOnce(Response.json([vendors[1]]));

  vi.stubGlobal("fetch", request);

  // Initially display both vendors
  await act(async () => {
    renderMap(<MapPage />);
  });

  expect(mapMarkers()).toHaveLength(2);

  // First automatic refresh fails
  await act(() => vi.advanceTimersByTimeAsync(30_000));

  // Previously loaded pins should remain
  expect(mapMarkers()).toHaveLength(2);

  // Warn the customer
  expect(screen.getByRole("status").textContent).toMatch(/outdated/i);

  // Next automatic refresh succeeds
  await act(() => vi.advanceTimersByTimeAsync(30_000));

  // Only Harbour Truck remains
  expect(mapMarkers()).toHaveLength(1);

  expect(screen.getByRole("img", { name: "Harbour Truck" })).toBeTruthy();

  // Outdated information warning disappears
  expect(screen.getByRole("status").textContent).not.toMatch(/outdated/i);
});
