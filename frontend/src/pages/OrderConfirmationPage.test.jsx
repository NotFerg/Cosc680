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
      Response.json({
        orderId: ORDER_ID,
        status: "received",
      })
    );

    vi.stubGlobal("fetch", fetchOrder);

    renderConfirmationPage();

    expect(
      await screen.findByRole("heading", {
        name: "Order received!",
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
        name: "View order status",
      }).getAttribute("href")
    ).toBe(`/orders/${ORDER_ID}`);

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
      screen.queryByText("Order received!")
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
      Response.json({
        orderId: OTHER_ORDER_ID,
        status: "received",
      })
    );

    vi.stubGlobal("fetch", fetchOrder);

    renderConfirmationPage();

    expect(
      (await screen.findByRole("alert")).textContent
    ).toContain("We couldn't verify your order details.");

    expect(
      screen.queryByText("Order received!")
    ).toBeNull();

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
        Response.json({
          orderId: ORDER_ID,
          status: "received",
        })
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
        name: "Order received!",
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
