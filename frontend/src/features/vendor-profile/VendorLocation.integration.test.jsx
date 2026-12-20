// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Browser, CircleMarker, latLng, Map as LeafletMap } from "leaflet";
import { useState } from "react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import VendorProfileForm from "./VendorProfileForm.jsx";
import VendorStatusPage from "../vendor-status/VendorStatusPage.jsx";
import { fetchVendorProfile, saveVendorProfile, VendorProfileRequestError } from "../../services/vendorProfileService.js";

vi.mock("../../auth/AuthProvider.jsx", () => ({
  useAuth: () => ({ user: { id: "operator" }, session: { access_token: "token" } }),
}));
vi.mock("../../lib/supabase.js", () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: "token", user: { id: "operator" } } } }) } },
}));
vi.mock("../../services/vendorProfileService.js", async (original) => ({
  ...await original(),
  fetchVendorProfile: vi.fn(),
  saveVendorProfile: vi.fn(),
}));
vi.mock("../../services/vendorStatusService.js", () => ({
  fetchVendorStatus: async () => ({ status: "open" }),
}));
const profile = { id: 1, name: "Fixture Truck", cuisine: "Fusion", description: "", businessHours: [] };
const savedLocation = { latitude: -43.533, longitude: 172.64, label: "Old site" };
const saveButton = () => screen.getByRole("button", { name: "Save" });
const field = name => screen.getByRole("textbox", { name });
const input = (name, value) => fireEvent.change(field(name), { target: { value } });

function Profile({ location }) {
  const [current, setCurrent] = useState({ ...profile, location });
  return <VendorProfileForm profile={current} userId="operator" onProfileSaved={setCurrent} />;
}

const originalSvgSupport = Browser.svg;
let setView;

beforeEach(() => {
  vi.resetAllMocks();
  // jsdom lacks the SVG feature probe Leaflet uses for its CircleMarker renderer.
  Browser.svg = true;
  setView = vi.spyOn(LeafletMap.prototype, "setView");
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  Browser.svg = originalSvgSupport;
});

function currentMap() {
  return setView.mock.contexts.at(-1);
}

function markerPosition(map = currentMap()) {
  let position;
  map.eachLayer(layer => {
    if (layer instanceof CircleMarker) position = layer.getLatLng();
  });
  return position;
}

function selectPosition(map, latitude, longitude) {
  act(() => { map.fire("click", { latlng: latLng(latitude, longitude) }); });
}

it("opens the first location picker in Christchurch and saves a map selection only through Profile Save", async () => {
  const location = { latitude: -43.51912, longitude: 172.65123, label: "" };
  fetchVendorProfile.mockResolvedValue({ ...profile, location });
  render(<Profile location={null} />);
  fireEvent.click(screen.getByRole("button", { name: "Set location" }));
  expect(screen.getByRole("region", { name: "Location picker map" })).toBeTruthy();
  const map = currentMap();
  expect(map.getCenter().equals([-43.5321, 172.6362])).toBe(true);
  expect(markerPosition(map)).toBeUndefined();
  expect(saveButton().disabled).toBe(true);

  selectPosition(map, -43.519121, 172.651234);
  expect(field("Latitude").value).toBe("-43.51912");
  expect(field("Longitude").value).toBe("172.65123");
  expect(currentMap()).toBe(map);
  expect(markerPosition(map).equals([location.latitude, location.longitude])).toBe(true);
  expect(screen.getByText("Unsaved changes")).toBeTruthy();
  expect(saveVendorProfile).not.toHaveBeenCalled();

  fireEvent.click(saveButton());
  expect(await screen.findByText("Profile saved successfully.")).toBeTruthy();
  expect(saveVendorProfile).toHaveBeenCalledWith(1, "token", expect.objectContaining({
    location: { latitude: location.latitude, longitude: location.longitude },
  }));
  expect(screen.getByRole("region", { name: "Saved location map" })).toBeTruthy();
});

it("loads a saved location, previews a move, and cancels just the location draft", () => {
  render(<Profile location={savedLocation} />);
  fireEvent.click(screen.getByRole("button", { name: "Edit location" }));
  expect(field("Latitude").value).toBe("-43.533");
  expect(field("Longitude").value).toBe("172.64");
  expect(field("Location label (optional)").value).toBe("Old site");
  expect(saveButton().disabled).toBe(true);
  const map = currentMap();
  expect(markerPosition(map).equals([-43.533, 172.64])).toBe(true);
  const zoom = map.getZoom();
  selectPosition(map, -43.51, 532.63);
  expect(field("Longitude").value).toBe("172.63000");
  expect(markerPosition(map).equals([-43.51, 172.63])).toBe(true);

  input("Latitude", "-43.5");
  expect(markerPosition(map).equals([-43.5, 172.63])).toBe(true);
  expect(currentMap()).toBe(map);
  expect(map.getZoom()).toBe(zoom);
  input("Description", "Keep this draft");
  fireEvent.click(screen.getByRole("button", { name: "Cancel location edit" }));
  expect(markerPosition().equals([-43.533, 172.64])).toBe(true);
  expect(field("Description").value).toBe("Keep this draft");
  expect(saveVendorProfile).not.toHaveBeenCalled();
});

it("rejects incomplete, invalid and out-of-range coordinates and saves and reloads the first location at zero", async () => {
  fetchVendorProfile.mockResolvedValue({ ...profile, location: { latitude: 0, longitude: 0, label: "" } });
  render(<Profile location={null} />);
  expect(screen.getByText("No location set.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Set location" }));
  input("Latitude", "0");
  expect(saveButton().disabled).toBe(true);
  for (const value of ["bad", "181", "Infinity", "0x15"]) {
    input("Longitude", value);
    expect(saveButton().disabled).toBe(true);
    expect(field("Longitude").getAttribute("aria-invalid")).toBe("true");
  }
  input("Longitude", "0");
  fireEvent.click(saveButton());
  expect(await screen.findByText("Profile saved successfully.")).toBeTruthy();
  expect(saveVendorProfile).toHaveBeenCalledWith(1, "token", expect.objectContaining({
    location: { latitude: 0, longitude: 0 },
  }));
  expect(markerPosition().equals([0, 0])).toBe(true);
  expect(saveButton().disabled).toBe(true);
});

it("sends only changed coordinates for a move and confirms the database representation", async () => {
  fetchVendorProfile.mockResolvedValue({ ...profile, location: { ...savedLocation, latitude: -43.12346 } });
  render(<Profile location={savedLocation} />);
  fireEvent.click(screen.getByRole("button", { name: "Edit location" }));
  input("Latitude", "-43.123456");
  fireEvent.click(saveButton());
  expect(await screen.findByText("Profile saved successfully.")).toBeTruthy();
  expect(saveVendorProfile).toHaveBeenCalledWith(1, "token", expect.objectContaining({
    location: { latitude: -43.123456, longitude: 172.64 },
  }));
  expect(markerPosition().equals([-43.12346, 172.64])).toBe(true);
  expect(screen.getByText("Old site")).toBeTruthy();
});

it("retains the draft after a confirmed rejection and locks further saves when the result is uncertain", async () => {
  saveVendorProfile.mockRejectedValueOnce(new VendorProfileRequestError("Check the vendor profile fields", 400));
  saveVendorProfile.mockRejectedValueOnce(new VendorProfileRequestError("Could not confirm", 503));
  render(<Profile location={savedLocation} />);
  fireEvent.click(screen.getByRole("button", { name: "Edit location" }));
  input("Longitude", "180");
  fireEvent.click(saveButton());
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(field("Longitude").value).toBe("180");
  expect(saveButton().disabled).toBe(false);
  fireEvent.click(saveButton());
  expect(await screen.findByText(/save outcome could not be confirmed/)).toBeTruthy();
  expect(saveButton().disabled).toBe(true);
  expect(field("Longitude").closest("fieldset").disabled).toBe(true);
  selectPosition(currentMap(), -43.52, 172.64);
  expect(field("Longitude").value).toBe("180");
  expect(fetchVendorProfile).not.toHaveBeenCalled();
});

it("prompts for a refresh when a confirmed save cannot be reloaded", async () => {
  fetchVendorProfile.mockRejectedValue(new Error("Temporary read failure"));
  render(<Profile location={savedLocation} />);
  fireEvent.click(screen.getByRole("button", { name: "Edit location" }));
  input("Location label (optional)", "");
  fireEvent.click(saveButton());
  expect(await screen.findByText(/Could not reload the latest profile/)).toBeTruthy();
  expect(screen.getByText("Profile saved successfully.")).toBeTruthy();
  expect(saveButton().disabled).toBe(true);
  expect(saveVendorProfile).toHaveBeenCalledWith(1, "token", expect.objectContaining({
    location: { ...savedLocation, label: "" },
  }));
});

it("keeps Vendor Status location read-only", async () => {
  fetchVendorProfile.mockResolvedValue({ ...profile, location: savedLocation });
  render(<MemoryRouter initialEntries={["/vendors/1/status"]}>
    <Routes><Route path="/vendors/:vendorId/status" element={<VendorStatusPage />} /></Routes>
  </MemoryRouter>);
  await waitFor(() => expect(markerPosition()?.equals([-43.533, 172.64])).toBe(true));
  const map = currentMap();
  expect(screen.queryByRole("region", { name: "Location picker map" })).toBeNull();
  selectPosition(map, -43.52, 172.65);
  expect(markerPosition(map).equals([-43.533, 172.64])).toBe(true);
  expect(saveVendorProfile).not.toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: "Edit location" })).toBeNull();
  expect(screen.queryByRole("textbox", { name: "Latitude" })).toBeNull();
});
