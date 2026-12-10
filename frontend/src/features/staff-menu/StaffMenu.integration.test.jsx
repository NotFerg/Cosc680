// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router";
import App from "../../App.jsx";
import { AuthProvider } from "../../auth/AuthProvider.jsx";
import StaffMenuPreview from "./StaffMenuPreview.jsx";

vi.mock("../../lib/supabase.js", () => ({ supabase: null }));

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

it("requires sign-in for a direct menu link, then loads that vendor using the configured API", async () => {
  let listener;
  const client = { auth: {
    getSession: async () => ({ data: { session: null }, error: null }),
    onAuthStateChange: (callback) => {
      listener = callback;
      return { data: { subscription: { unsubscribe() {} } } };
    },
  } };
  vi.stubEnv("VITE_API_BASE_URL", "https://api.example.test/");
  const fetchMenu = vi.fn().mockResolvedValue(Response.json([]));
  vi.stubGlobal("fetch", fetchMenu);
  render(
    <MemoryRouter initialEntries={["/vendors/17/manage-menu"]}>
      <AuthProvider client={client}><App /></AuthProvider>
    </MemoryRouter>,
  );
  await screen.findByRole("heading", { name: "Log In" });
  expect(fetchMenu).not.toHaveBeenCalled();
  act(() => listener("SIGNED_IN", {
    access_token: "menu-test-token",
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: { id: "staff", email: "staff@example.test" },
  }));
  expect(await screen.findByText("No menu items yet.")).toBeTruthy();
  expect(fetchMenu).toHaveBeenCalledExactlyOnceWith("https://api.example.test/api/vendors/17/staff-menu",
    expect.objectContaining({ headers: { Authorization: "Bearer menu-test-token" }, method: "GET", cache: "no-store" }));
  expect(screen.queryByRole("navigation")).toBeNull();
});

it("keeps fixture changes across preview remounts entirely within the tab", async () => {
  const view = render(<StaffMenuPreview />);
  fireEvent.click(await screen.findByRole("button", { name: "Mark Kūmara bowl unavailable" }));
  await screen.findByRole("button", { name: "Mark Kūmara bowl available" });
  view.unmount();
  render(<StaffMenuPreview />);
  expect(await screen.findByRole("button", { name: "Mark Kūmara bowl available" })).toBeTruthy();
});
