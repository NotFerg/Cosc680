// @vitest-environment jsdom

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";

import {
  MemoryRouter,
  Route,
  Routes,
} from "react-router";

import { OrderConfirmationPage } from "./OrderConfirmationPage.jsx";
import { useAuth } from "../auth/AuthProvider.jsx";

vi.mock("../auth/AuthProvider.jsx", () => ({
  useAuth: vi.fn(),
}));

const ORDER_ID = "11111111-1111-4111-8111-111111111111";

const OTHER_ORDER_ID =
  "22222222-2222-4222-8222-222222222222";

const receipt = {
  orderId: ORDER_ID,
  status: "received",
  vendorName: "Fixture Food Truck",
  pickupAddress: "328 Tuam St",
  estimatedPickupAt: "2026-12-12T04:25:00Z",
  totalCents: 1502,
};

beforeEach(() => {
  vi.resetAllMocks();

  vi.mocked(useAuth).mockReturnValue({
    status: "authenticated",
    session: {
      access_token: "mock-access-token",
      user: {
        id: "user-123",
      },
    },
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderConfirmationPage(orderId = ORDER_ID) {
  return render(
    <MemoryRouter
      initialEntries={[
        `/orders/${orderId}/confirmation`,
      ]}
    >
      <Routes>
        <Route
          path="/orders/:orderId/confirmation"
          element={<OrderConfirmationPage />}
        />
      </Routes>
    </MemoryRouter>
  );
}

describe("OrderConfirmationPage", () => {
  it("displays the verified order reference and pickup payment information", async () => {
    const fetchOrder = vi.fn().mockResolvedValueOnce(
      Response.json(receipt)
    );

    vi.stubGlobal("fetch", fetchOrder);

    renderConfirmationPage();

    expect(
      await screen.findByRole("heading", {
        name: "Thank You!",
      })
    ).toBeTruthy();

    expect(
      screen.getByText(ORDER_ID)
    ).toBeTruthy();

    expect(
      screen.getByRole("heading", {
        name: "Payment at pickup",
      })
    ).toBeTruthy();

    expect(
      screen.getByText(
        /Please pay in person when you collect your order/
      )
    ).toBeTruthy();

    expect(
      screen.getByText("No online payment is required.")
    ).toBeTruthy();

    expect(
      screen.getByRole("link", {
        name: "Track Order",
      }).getAttribute("href")
    ).toBe(`/orders/${ORDER_ID}`);

    expect(screen.getByText(receipt.vendorName)).toBeTruthy();
    expect(screen.getByText(receipt.pickupAddress)).toBeTruthy();
    expect(screen.getByText(/^5:25 pm$/i)).toBeTruthy();
    expect(screen.getByText("$15.02 NZD")).toBeTruthy();

    expect(fetchOrder).toHaveBeenCalledTimes(1);

    expect(fetchOrder).toHaveBeenCalledWith(
      expect.stringContaining(`/api/orders/${ORDER_ID}`),
      expect.objectContaining({
        headers: {
          Authorization: "Bearer mock-access-token",
        },
        cache: "no-store",
      })
    );
  });

  it("handles missing pickup details on older orders without losing a zero total", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(Response.json({
      ...receipt,
      vendorName: null,
      pickupAddress: null,
      estimatedPickupAt: null,
      totalCents: 0,
    })));

    renderConfirmationPage();

    expect(await screen.findByText("Vendor unavailable")).toBeTruthy();
    expect(screen.getByText("Address unavailable")).toBeTruthy();
    expect(screen.getByText("Unavailable")).toBeTruthy();
    expect(screen.getByText("$0.00 NZD")).toBeTruthy();
  });

  it("does not display confirmation details when the order is not found", async () => {
    const fetchOrder = vi.fn().mockResolvedValueOnce(
      new Response(null, {
        status: 404,
      })
    );

    vi.stubGlobal("fetch", fetchOrder);

    renderConfirmationPage();

    expect(
      (await screen.findByRole("alert")).textContent
    ).toContain("We couldn't find that order.");

    expect(
      screen.queryByText("Thank You!")
    ).toBeNull();

    expect(
      screen.queryByText(ORDER_ID)
    ).toBeNull();

    expect(
      screen.queryByText("Payment at pickup")
    ).toBeNull();
  });

  it("rejects a response containing a mismatched order ID", async () => {
    const fetchOrder = vi.fn().mockResolvedValueOnce(
      Response.json({ ...receipt, orderId: OTHER_ORDER_ID })
    );

    vi.stubGlobal("fetch", fetchOrder);

    renderConfirmationPage();

    expect(
      (await screen.findByRole("alert")).textContent
    ).toContain("We couldn't verify your order details.");

    expect(
      screen.queryByText("Thank You!")
    ).toBeNull();

    expect(screen.queryByText(receipt.vendorName)).toBeNull();
    expect(screen.queryByText(receipt.pickupAddress)).toBeNull();
    expect(screen.queryByText("$15.02 NZD")).toBeNull();

    expect(
      screen.queryByText(OTHER_ORDER_ID)
    ).toBeNull();

    expect(
      screen.queryByText(ORDER_ID)
    ).toBeNull();
  });

  it("retries failed verification without submitting another order", async () => {
    const fetchOrder = vi.fn()
      .mockRejectedValueOnce(
        new Error("Network failure")
      )
      .mockResolvedValueOnce(
        Response.json(receipt)
      );

    vi.stubGlobal("fetch", fetchOrder);

    renderConfirmationPage();

    expect(
      (await screen.findByRole("alert")).textContent
    ).toContain("Do not submit another order.");

    fireEvent.click(
      screen.getByRole("button", {
        name: "Retry verification",
      })
    );

    expect(
      await screen.findByRole("heading", {
        name: "Thank You!",
      })
    ).toBeTruthy();

    expect(
      screen.getByText(ORDER_ID)
    ).toBeTruthy();

    expect(fetchOrder).toHaveBeenCalledTimes(2);

    for (const [url, options] of fetchOrder.mock.calls) {
      expect(url).toContain(`/api/orders/${ORDER_ID}`);
      expect(options.method ?? "GET").toBe("GET");
    }
  });
});
