// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useAuth } from "../auth/AuthProvider.jsx";
import CartPage from "../pages/CartPage.jsx";
import VendorMenuPage from "../pages/VendorMenuPage.jsx";
import { CartProvider } from "./CartProvider.jsx";

vi.mock("../auth/AuthProvider.jsx", () => ({ useAuth: vi.fn() }));

const coffee = { item_no: 1, name: "Coffee", price_nzd: 5, is_available: true };
const pie = { item_no: 1, name: "Pie", price_nzd: 7, is_available: true };
const orderId = "11111111-1111-4111-8111-111111111111";
let vendorStatus;
let menu;
let postOrder;

function signIn(id) {
  const user = { id };
  vi.mocked(useAuth).mockReturnValue({
    status: "authenticated", user, session: { user, access_token: "test-token" },
  });
}

beforeEach(() => {
  signIn("customer-a");
  vendorStatus = "open";
  menu = [coffee];
  postOrder = vi.fn(() => Response.json({ orderId, status: "received" }, { status: 201 }));
  vi.stubGlobal("fetch", vi.fn(async (url, options) => {
    const path = new URL(url, "https://cart.example.test").pathname;
    if (path === "/api/orders" && options?.method === "POST") return postOrder(options);
    if (path === "/api/vendors/1") return Response.json({ id: 1, name: "Cafe", status: vendorStatus });
    if (path === "/api/vendors/1/menu") return Response.json(menu);
    if (path === "/api/vendors/2") return Response.json({ id: 2, name: "Bakery", status: "open" });
    if (path === "/api/vendors/2/menu") return Response.json([pie]);
    throw new Error(`Unexpected cart request: ${path}`);
  }));
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

function Shop({ path = "/vendors/1/menu" }) {
  return (
    <MemoryRouter initialEntries={[path]}>
      <CartProvider>
        <Link to="/vendors/2/menu">Bakery menu</Link>
        <Link to="/cart">Cart</Link>
        <Routes>
          <Route path="/vendors/:vendorId/menu" element={<VendorMenuPage />} />
          <Route path="/cart" element={<CartPage />} />
          <Route path="/orders/:orderId/confirmation" element={<p>Confirmed</p>} />
        </Routes>
      </CartProvider>
    </MemoryRouter>
  );
}

async function startOrder() {
  const view = render(<Shop />);
  fireEvent.click(await screen.findByRole("button", { name: "+" }));
  return view;
}

function openCart() {
  fireEvent.click(screen.getByRole("link", { name: "Cart" }));
}

function placeOrder() {
  fireEvent.click(screen.getByRole("button", { name: "Place order" }));
}

it("restores quantities after a refresh once authentication resolves and saves removals", async () => {
  const first = await startOrder();
  openCart();
  fireEvent.click(screen.getByRole("button", { name: "Increase quantity of Coffee" }));
  first.unmount();

  vi.mocked(useAuth).mockReturnValue({ status: "loading" });
  const reloaded = render(<Shop path="/cart" />);
  signIn("customer-a");
  reloaded.rerender(<Shop path="/cart" />);
  expect(screen.getByRole("heading", { name: "$10.00" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Remove Coffee" }));
  reloaded.unmount();
  render(<Shop path="/cart" />);
  expect(screen.getByText("Your order is empty.")).toBeTruthy();
});

it("keeps all items on cancel and clears the saved cart only after confirmation", async () => {
  const prompt = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
  menu = [coffee, { ...pie, item_no: 2 }];
  const view = render(<Shop />);
  const buttons = await screen.findAllByRole("button", { name: "+" });
  for (const button of buttons) fireEvent.click(button);
  openCart();

  const clear = screen.getByRole("button", { name: "Clear cart" });
  fireEvent.click(clear);
  expect(prompt).toHaveBeenCalledOnce();
  expect(screen.getByRole("heading", { name: "$12.00" })).toBeTruthy();

  fireEvent.click(clear);
  expect(screen.getByText("Your order is empty.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Clear cart" })).toBeNull();
  view.unmount();
  render(<Shop path="/cart" />);
  expect(screen.getByText("Your order is empty.")).toBeTruthy();
  expect(postOrder).not.toHaveBeenCalled();
});

it("does not restore someone else's cart or bring it back after logout", async () => {
  const first = await startOrder();
  first.unmount();
  signIn("customer-b");
  const second = render(<Shop path="/cart" />);
  expect(screen.getByText("Your order is empty.")).toBeTruthy();
  second.unmount();

  const shop = await startOrder();
  openCart();
  vi.mocked(useAuth).mockReturnValue({ status: "unauthenticated" });
  shop.rerender(<Shop />);
  shop.unmount();
  signIn("customer-b");
  render(<Shop path="/cart" />);
  expect(screen.getByText("Your order is empty.")).toBeTruthy();
});

it.each([false, true])("asks before replacing a different truck's cart (confirm=%s)", async (confirm) => {
  const prompt = vi.spyOn(window, "confirm").mockReturnValue(confirm);
  await startOrder();
  fireEvent.click(screen.getByRole("link", { name: "Bakery menu" }));
  await screen.findByRole("heading", { name: "Pie" });
  expect(prompt).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "+" }));
  expect(prompt).toHaveBeenCalledOnce();
  openCart();
  expect(screen.getByRole("heading", { name: confirm ? "Pie" : "Coffee" })).toBeTruthy();
  expect(screen.queryByRole("heading", { name: confirm ? "Coffee" : "Pie" })).toBeNull();
  expect(screen.getByRole("link", { name: "Continue selecting items" }).getAttribute("href"))
    .toBe(confirm ? "/vendors/2/menu" : "/vendors/1/menu");
});

it.each([
  ["closed", [coffee]],
  ["sold_out", [coffee]],
  [null, [coffee]],
  ["open", []],
  ["open", [{ ...coffee, is_available: false }]],
])("keeps the cart and blocks checkout after availability changes (%s, %j)", async (status, items) => {
  await startOrder();
  openCart();
  vendorStatus = status;
  menu = items;
  placeOrder();
  await screen.findByRole("alert");
  expect(postOrder).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Remove Coffee" }).disabled).toBe(false);
});

it("lets the customer review a changed price before confirming once and clears the saved cart", async () => {
  const view = await startOrder();
  openCart();
  menu = [{ ...coffee, price_nzd: 6.5 }];
  placeOrder();
  expect((await screen.findByRole("alert")).textContent).toMatch(/price/i);
  expect(postOrder).not.toHaveBeenCalled();
  expect(screen.getByRole("heading", { name: "$6.50" })).toBeTruthy();
  placeOrder();
  await screen.findByText("Confirmed");
  expect(postOrder).toHaveBeenCalledOnce();
  view.unmount();
  render(<Shop path="/cart" />);
  expect(screen.getByText("Your order is empty.")).toBeTruthy();
});

it("keeps a pending order locked if the customer refreshes before the server replies", async () => {
  const view = await startOrder();
  openCart();
  const pending = Promise.withResolvers();
  postOrder.mockReturnValueOnce(pending.promise);
  placeOrder();
  await waitFor(() => expect(postOrder).toHaveBeenCalledOnce());
  expect(screen.getByRole("button", { name: "Clear cart" }).disabled).toBe(true);
  view.unmount();
  render(<Shop path="/cart" />);
  expect(screen.getByText("Order status unknown")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Clear cart" }).disabled).toBe(true);
  expect(screen.getByRole("button", { name: "Place order" }).disabled).toBe(true);
  await act(async () => {
    pending.resolve(Response.json({ orderId, status: "received" }, { status: 201 }));
  });
  expect(postOrder).toHaveBeenCalledOnce();
});

it("allows retry after a failed menu check, but never resubmits an uncertain order on refresh", async () => {
  const view = await startOrder();
  openCart();
  vi.mocked(fetch).mockRejectedValueOnce(new TypeError("Offline"));
  placeOrder();
  await screen.findByRole("alert");
  expect(postOrder).not.toHaveBeenCalled();
  postOrder.mockRejectedValueOnce(new TypeError("Response lost"));
  placeOrder();
  await screen.findByText("Order status unknown");
  view.unmount();
  render(<Shop path="/cart" />);
  expect(screen.getByText("Order status unknown")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Place order" }).disabled).toBe(true);
  expect(postOrder).toHaveBeenCalledOnce();
});

it("does not submit a previous customer's order if the account changes during checks", async () => {
  const view = await startOrder();
  openCart();
  const pending = Promise.withResolvers();
  vi.mocked(fetch).mockImplementationOnce(() => pending.promise);
  placeOrder();
  expect(screen.getByRole("button", { name: "Remove Coffee" }).disabled).toBe(true);
  signIn("customer-b");
  view.rerender(<Shop />);
  await act(async () => {
    pending.resolve(Response.json({ id: 1, name: "Cafe", status: "open" }));
  });
  expect(screen.getByText("Your order is empty.")).toBeTruthy();
  expect(postOrder).not.toHaveBeenCalled();
});
