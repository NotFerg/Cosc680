// @vitest-environment jsdom

import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "../App.jsx";
import { AuthProvider } from "../auth/AuthProvider.jsx";

vi.mock("leaflet", () => ({
  divIcon: () => ({}),
}));

vi.mock("react-leaflet", () => ({
  MapContainer: ({ center, zoom, keyboard, zoomControl, children }) => (
    <div
      data-testid="leaflet-map"
      data-center={center.join(",")}
      data-zoom={zoom}
      data-keyboard={keyboard}
      data-zoom-control={zoomControl}
    >
      {children}
    </div>
  ),
  TileLayer: ({ url, attribution }) => <span data-testid="tile-layer" data-url={url}>{attribution}</span>,
  Marker: ({ title, position }) => <img alt={title} data-position={position.join(",")} />,
  Popup: ({ children }) => children,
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

function renderMap() {
  return render(<MemoryRouter initialEntries={["/map"]}><App /></MemoryRouter>);
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("the public food truck map", () => {
  it("provides a Home link for visitors", () => {
    render(
      <MemoryRouter>
        <AuthProvider client={null}><App /></AuthProvider>
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: "View food trucks on a map" }).getAttribute("href")).toBe("/map");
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
      zoomControl: "true",
    });
    expect(screen.getByTestId("tile-layer").dataset.url).toBe("https://tile.openstreetmap.org/{z}/{x}/{y}.png");
    expect(screen.getByText(/OpenStreetMap/)).toBeTruthy();
    expect(getCurrentPosition).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledWith("/api/vendors/map", { signal: expect.any(AbortSignal) });
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
    expect(screen.queryAllByRole("img")).toHaveLength(0);
    expect(screen.queryByRole("list", { name: "Food truck status legend" })).toBeNull();
  });

  it("renders the named markers at the saved coordinates even when status is missing or closed", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "https://api.example.test/");
    const fetchMock = vi.fn().mockResolvedValue(Response.json(vendors));
    vi.stubGlobal("fetch", fetchMock);
    renderMap();

    expect((await screen.findByRole("img", { name: "Central Truck" })).dataset.position).toBe("-43.53,172.61");
    expect(screen.getByRole("img", { name: "Harbour Truck" }).dataset.position).toBe("-43.6,172.72");
    expect(screen.getAllByRole("img")).toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledWith("https://api.example.test/api/vendors/map", {
      signal: expect.any(AbortSignal),
    });
  });

  it.each([
    ["HTTP failure", () => Promise.resolve(new Response(null, { status: 500 }))],
    ["network failure", () => Promise.reject(new TypeError("Failed to fetch"))],
    ["invalid payload", () => Promise.resolve(Response.json([{ id: 101, name: "Truck", location: null }]))],
  ])("keeps the map and shows no substitute markers on %s", async (_reason, fetchFixture) => {
    vi.stubGlobal("fetch", vi.fn(fetchFixture));
    renderMap();

    await screen.findByText("Could not load food truck locations.");
    expect(screen.getByRole("region", { name: "Food truck map" })).toBeTruthy();
    expect(screen.queryAllByRole("img")).toHaveLength(0);
  });

  it("aborts the in-flight request when leaving the page", async () => {
    const fetchMock = vi.fn(() => new Promise(() => {}));
    vi.stubGlobal("fetch", fetchMock);
    const { unmount } = renderMap();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    const { signal } = fetchMock.mock.calls[0][1];

    expect(signal.aborted).toBe(false);
    unmount();
    expect(signal.aborted).toBe(true);
  });
});
