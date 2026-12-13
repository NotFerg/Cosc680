/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { StaffMenuRequestError } from "../../services/staffMenuService.js";
import StaffMenuWorkspace from "./StaffMenuWorkspace.jsx";

const soup = { item_no: 1, name: "Soup", description: "Miso", price_nzd: 9, is_available: true };
const toastie = { item_no: 2, name: "Toastie", description: null, price_nzd: 10, is_available: false };

afterEach(cleanup);

function renderMenu(overrides = {}) {
  const source = {
    list: vi.fn(async () => [soup, toastie]),
    create: vi.fn(async (changes) => ({ ...changes, item_no: 3, is_available: true, price_nzd: Number(changes.price_nzd) })),
    update: vi.fn(async (_number, changes) => ({ ...soup, ...changes })),
    ...overrides,
  };
  render(<StaffMenuWorkspace source={source} />);
  return source;
}

function fill(label, value) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

async function startCreate() {
  await screen.findByRole("heading", { name: "Soup" });
  fireEvent.click(screen.getByRole("button", { name: "Add Item", exact: true }));
}

function save() {
  fireEvent.click(screen.getByRole("button", { name: "Save item" }));
}

it("shows loading, unavailable items, load errors and the empty state after retry", async () => {
  const list = vi.fn().mockRejectedValueOnce(new Error("Disconnected")).mockResolvedValueOnce([]);
  renderMenu({ list });
  expect(screen.getByText("Loading menu…")).toBeTruthy();
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Could not load the menu. Try again.");
  fireEvent.click(screen.getByRole("button", { name: "Reload menu" }));
  expect(await screen.findByText("No menu items yet.")).toBeTruthy();
});

it("shows a permission failure and disables the editor", async () => {
  renderMenu({ list: vi.fn().mockRejectedValue(new StaffMenuRequestError("Forbidden", 403)) });
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "You do not have staff access to this menu.");
  expect(screen.getByRole("button", { name: "Add Item" }).disabled).toBe(true);
});

it("validates names and prices, then sends a single create while saving", async () => {
  let resolveCreate;
  const create = vi.fn(() => new Promise((resolve) => { resolveCreate = resolve; }));
  renderMenu({ create });
  await startCreate();
  fill("Name", " ");
  fill("Price (NZD)", "1.234");
  save();
  expect(screen.getAllByRole("alert")).toHaveLength(2);
  expect(create).not.toHaveBeenCalled();
  fill("Name", "  Rice  ");
  fill("Price (NZD)", "4.00");
  save();
  fireEvent.submit(screen.getByRole("form", { name: "Add item" }));
  expect(create).toHaveBeenCalledExactlyOnceWith({ name: "Rice", description: null, price_nzd: "4.00" });
  expect(screen.getByRole("button", { name: "Saving…" }).matches(":disabled")).toBe(true);
  resolveCreate({ item_no: 3, name: "Rice", description: null, price_nzd: 4, is_available: true });
  expect(await screen.findByText("Item added.")).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Rice" })).toBeTruthy();
});

it("prefills edits and sends explicit null only for the cleared field", async () => {
  const { update } = renderMenu();
  fireEvent.click(await screen.findByRole("button", { name: "Edit Soup" }));
  expect(screen.getByLabelText("Name").value).toBe("Soup");
  expect(screen.getByLabelText("Description (optional)").value).toBe("Miso");
  expect(screen.getByLabelText("Price (NZD)").value).toBe("9");
  fill("Description (optional)", "");
  save();
  expect(await screen.findByText("Item updated.")).toBeTruthy();
  expect(update).toHaveBeenCalledExactlyOnceWith(1, { description: null });
});

it("toggles in both directions and keeps the saved state after a rejected update", async () => {
  const update = vi.fn(async (_number, changes) => ({ ...soup, ...changes }));
  renderMenu({ update });
  fireEvent.click(await screen.findByRole("button", { name: "Mark Soup unavailable" }));
  fireEvent.click(await screen.findByRole("button", { name: "Mark Soup available" }));
  expect(await screen.findByRole("button", { name: "Mark Soup unavailable" })).toBeTruthy();
  expect(update.mock.calls).toEqual([[1, { is_available: false }], [1, { is_available: true }]]);
  update.mockRejectedValueOnce(new StaffMenuRequestError("Save rejected", 400));
  fireEvent.click(screen.getByRole("button", { name: "Mark Soup unavailable" }));
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Save rejected");
  const row = screen.getByRole("heading", { name: "Soup" }).closest("li");
  expect(within(row).getByText("Available")).toBeTruthy();
});

it("preserves a draft after a rejected or uncertain create, and never retries the POST", async () => {
  const saved = { item_no: 3, name: "Rice", description: null, price_nzd: 4, is_available: true };
  const create = vi.fn().mockRejectedValueOnce(new StaffMenuRequestError("Save rejected", 400))
    .mockRejectedValueOnce(new Error("Lost response"));
  const list = vi.fn().mockResolvedValueOnce([soup]).mockResolvedValueOnce([soup, saved]);
  renderMenu({ create, list });
  await startCreate();
  fill("Name", "Rice");
  fill("Price (NZD)", "4");
  save();
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Save rejected");
  expect(screen.getByLabelText("Name").value).toBe("Rice");
  save();
  expect(await screen.findByText(/Check the refreshed menu/)).toBeTruthy();
  expect(screen.getByLabelText("Name").value).toBe("Rice");
  expect(screen.getByRole("heading", { name: "Rice" })).toBeTruthy();
  expect(create).toHaveBeenCalledTimes(2);
  expect(list).toHaveBeenCalledTimes(2);
});

it("blocks retry after an uncertain create until a menu reload succeeds", async () => {
  const create = vi.fn().mockRejectedValue(new Error("Lost response"));
  const list = vi.fn().mockResolvedValueOnce([soup]).mockRejectedValueOnce(new Error("Offline"))
    .mockResolvedValueOnce([soup]);
  renderMenu({ create, list });
  await startCreate();
  fill("Name", "Rice");
  fill("Price (NZD)", "4");
  save();
  await screen.findByText(/Reload the menu before trying again/);
  expect(screen.getByRole("button", { name: "Save item" }).disabled).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Reload menu" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Save item" }).disabled).toBe(false));
  expect(screen.getByLabelText("Name").value).toBe("Rice");
  expect(create).toHaveBeenCalledTimes(1);
});
