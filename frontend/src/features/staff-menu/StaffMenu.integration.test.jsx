// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MemoryRouter, useNavigate } from "react-router";
import App from "../../App.jsx";
import { AuthProvider } from "../../auth/AuthProvider.jsx";
import StaffMenuPreview from "./StaffMenuPreview.jsx";

vi.mock("../../lib/supabase.js", () => ({ supabase: null }));

const item = {
  item_no: 1, name: "Assigned vendor item", description: null,
  price_nzd: 7.5, is_available: true,
};

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

function session(user = "staff", token = "menu-test-token") {
  return {
    access_token: token,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: { id: user, email: `${user}@example.test` },
  };
}

function SwitchVendor() {
  const navigate = useNavigate();
  return <button onClick={() => navigate("/vendors/2/manage-menu")}>Switch vendor in test</button>;
}

function renderMenu(path, { initialSession = session(), fetchMenu, switchVendor = false } = {}) {
  let listener;
  const client = { auth: {
    getSession: async () => ({ data: { session: initialSession }, error: null }),
    onAuthStateChange: (callback) => {
      listener = callback;
      return { data: { subscription: { unsubscribe() {} } } };
    },
  } };
  vi.stubEnv("VITE_API_BASE_URL", "https://api.example.test/");
  vi.stubGlobal("fetch", fetchMenu);
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider client={client}>
        <App />
        {switchVendor && <SwitchVendor />}
      </AuthProvider>
    </MemoryRouter>,
  );
  return { signIn: () => act(() => listener("SIGNED_IN", session())) };
}

function vendorNavigation() {
  return screen.getByRole("navigation", { name: "Vendor navigation" });
}

it.each(["17", "017"])("requires sign-in for vendor %s, then returns to the direct Menu route", async (id) => {
  const fetchMenu = vi.fn().mockResolvedValue(Response.json([]));
  const { signIn } = renderMenu(`/vendors/${id}/manage-menu`, { initialSession: null, fetchMenu });
  await screen.findByRole("heading", { name: "Log In" });
  expect(fetchMenu).not.toHaveBeenCalled();
  expect(screen.queryByRole("navigation", { name: "Vendor navigation" })).toBeNull();
  signIn();
  expect(await screen.findByText("No menu items yet.")).toBeTruthy();
  expect(fetchMenu).toHaveBeenCalledExactlyOnceWith(`https://api.example.test/api/vendors/${id}/staff-menu`,
    expect.objectContaining({ headers: { Authorization: "Bearer menu-test-token" }, method: "GET", cache: "no-store" }));
  expect(within(vendorNavigation()).getByRole("link", { name: "Menu" }).getAttribute("aria-current")).toBe("page");
});

it("opens Menu from Patrick's sidebar without a second navigation or heading", async () => {
  const fetchMenu = vi.fn(async url => Response.json(url.endsWith("/staff-menu") ? [item] : []));
  renderMenu("/vendors/1", { fetchMenu });
  await screen.findByRole("heading", { name: "Dashboard" });
  const menu = within(vendorNavigation()).getByRole("link", { name: "Menu" });
  expect(menu.getAttribute("href")).toBe("/vendors/1/manage-menu");
  expect(fetchMenu.mock.calls.some(([url]) => url.endsWith("/staff-menu"))).toBe(false);
  fireEvent.click(menu);
  expect(await screen.findByRole("heading", { name: item.name })).toBeTruthy();
  expect(menu.getAttribute("aria-current")).toBe("page");
  expect(screen.getAllByRole("navigation")).toHaveLength(1);
  expect(screen.getAllByRole("main")).toHaveLength(1);
  expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  expect(within(screen.getByRole("main")).getByRole("heading", { name: "Menu", level: 1 })).toBeTruthy();
});

it("uses the new vendor ID and clears the previous menu after a forbidden vendor switch", async () => {
  const fetchMenu = vi.fn()
    .mockResolvedValueOnce(Response.json([item]))
    .mockResolvedValueOnce(Response.json({ message: "Forbidden" }, { status: 403 }));
  renderMenu("/vendors/1/manage-menu", { fetchMenu, switchVendor: true });
  await screen.findByRole("heading", { name: item.name });
  fireEvent.click(screen.getByRole("button", { name: "Switch vendor in test" }));
  expect(await screen.findByText("You do not have staff access to this menu.")).toBeTruthy();
  expect(fetchMenu.mock.calls.map(([url]) => url)).toEqual([
    "https://api.example.test/api/vendors/1/staff-menu",
    "https://api.example.test/api/vendors/2/staff-menu",
  ]);
  expect(within(vendorNavigation()).getByRole("link", { name: "Menu" }).getAttribute("href"))
    .toBe("/vendors/2/manage-menu");
  expect(screen.queryByText(item.name)).toBeNull();
  expect(screen.getByRole("button", { name: "Add Item" }).disabled).toBe(true);
});

it("keeps menu editing unavailable when the API denies a signed-in customer", async () => {
  const fetchMenu = vi.fn().mockResolvedValue(Response.json({ message: "Forbidden" }, { status: 403 }));
  renderMenu("/vendors/1/manage-menu", { initialSession: session("customer", "customer-token"), fetchMenu });
  expect(await screen.findByText("You do not have staff access to this menu.")).toBeTruthy();
  expect(fetchMenu).toHaveBeenCalledExactlyOnceWith("https://api.example.test/api/vendors/1/staff-menu",
    expect.objectContaining({ headers: { Authorization: "Bearer customer-token" } }));
  expect(screen.getByRole("button", { name: "Add Item" }).disabled).toBe(true);
  expect(screen.queryByRole("button", { name: /^Edit/ })).toBeNull();
});

it("keeps the public vendor menu outside the staff layout", async () => {
  const fetchMenu = vi.fn(async (url) => Response.json(
    url.endsWith("/menu") ? [item] : { id: 1, name: "Public fixture vendor" },
  ));
  renderMenu("/vendors/1/menu", { initialSession: null, fetchMenu });
  expect(await screen.findByRole("heading", { name: item.name })).toBeTruthy();
  expect(screen.queryByRole("navigation", { name: "Vendor navigation" })).toBeNull();
  expect(fetchMenu.mock.calls.map(([url]) => url).sort()).toEqual([
    "https://api.example.test/api/vendors/1",
    "https://api.example.test/api/vendors/1/menu",
  ]);
});

it("keeps fixture changes across preview remounts entirely within the tab", async () => {
  const view = render(<StaffMenuPreview />);
  fireEvent.click(await screen.findByRole("button", { name: "Mark Kūmara bowl unavailable" }));
  await screen.findByRole("button", { name: "Mark Kūmara bowl available" });
  view.unmount();
  render(<StaffMenuPreview />);
  expect(await screen.findByRole("button", { name: "Mark Kūmara bowl available" })).toBeTruthy();
});
