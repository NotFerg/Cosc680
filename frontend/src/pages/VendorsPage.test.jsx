// @vitest-environment jsdom

import { act, cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, expect, it, vi } from "vitest";
import VendorsPage from "./VendorsPage.jsx";

// Simulate vendor information returned by the backend
function truck(status) {
  return Response.json([{ id: 1, name: "Flame5", status }]);
}

// Render the page using a simulated backend
async function openPage(fetchMock) {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", fetchMock);

  let page;

  await act(async () => {
    page = render(
      <MemoryRouter>
        <VendorsPage />
      </MemoryRouter>,
    );
  });

  return page;
}

// Simulate time passing
function advance(ms) {
  return act(() => vi.advanceTimersByTimeAsync(ms));
}

// Reset the testing environment after each test
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("updates the status after 30 seconds", async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(truck("open"))
    .mockResolvedValueOnce(truck("closed"));

  await openPage(request);

  // Initially the vendor is open
  expect(screen.getByText("Open")).toBeTruthy();

  // No refresh before 30 seconds
  await advance(29_999);
  expect(request).toHaveBeenCalledTimes(1);

  // Refresh exactly at 30 seconds
  await advance(1);
  expect(request).toHaveBeenCalledTimes(2);

  // The updated status should appear
  expect(screen.getByText("Closed")).toBeTruthy();
});

it("keeps the last status on failure and recovers", async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(truck("open"))
    .mockRejectedValueOnce(new Error("Offline"))
    .mockResolvedValueOnce(truck("sold_out"));

  await openPage(request);

  // First refresh fails
  await advance(30_000);

  // Previous information remains visible
  expect(screen.getByText("Open")).toBeTruthy();

  // Customer receives an outdated information warning
  expect(screen.getByRole("alert").textContent).toMatch(/outdated/i);

  // Connection recovers
  await advance(30_000);

  // Updated information appears and warning disappears
  expect(screen.getByText("Sold Out")).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
});

it("stops polling when the customer leaves", async () => {
  const request = vi.fn().mockResolvedValueOnce(truck("open"));

  const page = await openPage(request);

  // Simulate leaving the page
  page.unmount();

  // Simulate another minute passing
  await advance(60_000);

  // Only the original request should have occurred
  expect(request).toHaveBeenCalledTimes(1);
});

it("cancels an unfinished request when the customer leaves", async () => {
  // Simulate a request that never finishes
  const request = vi.fn(() => new Promise(() => {}));

  const page = await openPage(request);

  // Retrieve the signal passed into fetch
  const signal = request.mock.calls[0][1].signal;

  expect(signal.aborted).toBe(false);

  // Simulate navigating away
  page.unmount();

  expect(signal.aborted).toBe(true);
});
