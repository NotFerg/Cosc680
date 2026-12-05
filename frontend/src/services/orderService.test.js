import { afterEach, describe, expect, it, vi } from "vitest";
import { submitPickupOrder } from "./orderService.js";

const order = {
  vendorId: 1,
  items: [
    { itemNo: 1, quantity: 2 },
    { itemNo: 2, quantity: 1 },
  ],
};

const accessToken = "test-access-token";

const orderId = "d81e8e75-398a-429b-aab0-c473767d1ef3";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("submitPickupOrder", () => {
  it("returns success for a valid HTTP 201 response", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      status: 201,
      json: async () => ({
        orderId,
        status: "received",
      }),
    });

    vi.stubGlobal("fetch", fetchMock);

    const result = await submitPickupOrder(order, accessToken);

    expect(result).toEqual({
      outcome: "success",
      orderId,
      status: "received",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([400, 401, 403, 404, 409])(
    "returns rejected for HTTP %i",
    async (status) => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue({ status })
      );

      const result = await submitPickupOrder(order, accessToken);

      expect(result.outcome).toBe("rejected");
      expect(result.message).toBeTruthy();
    }
  );

  it.each([500, 502, 503, 504])(
    "returns unknown for HTTP %i",
    async (status) => {
      const fetchMock = vi.fn().mockResolvedValue({ status });

      vi.stubGlobal("fetch", fetchMock);

      const result = await submitPickupOrder(order, accessToken);

      expect(result.outcome).toBe("unknown");
      expect(result.message).toContain("may have been accepted");
      expect(fetchMock).toHaveBeenCalledTimes(1);
    }
  );

  it("returns unknown when the network request fails", async () => {
    const fetchMock = vi.fn().mockRejectedValue(
      new TypeError("Failed to fetch")
    );

    vi.stubGlobal("fetch", fetchMock);

    const result = await submitPickupOrder(order, accessToken);

    expect(result.outcome).toBe("unknown");
    expect(result.message).toContain("may have been accepted");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("returns unknown when the request times out", async () => {
    const fetchMock = vi.fn().mockRejectedValue(
      new DOMException("Request timed out", "TimeoutError")
    );

    vi.stubGlobal("fetch", fetchMock);

    const result = await submitPickupOrder(order, accessToken);

    expect(result.outcome).toBe("unknown");
    expect(result.message).toContain("may have been accepted");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const options = fetchMock.mock.calls[0][1];
    expect(options.signal).toBeInstanceOf(AbortSignal);
  });

  it.each([
    {},
    { orderId: "invalid-id", status: "received" },
    { orderId, status: "invalid-status" },
    null,
  ])(
    "returns unknown for an invalid HTTP 201 response",
    async (data) => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue({
          status: 201,
          json: async () => data,
        })
      );

      const result = await submitPickupOrder(order, accessToken);

      expect(result.outcome).toBe("unknown");
    }
  );

  it("returns unknown when the response body cannot be parsed", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        status: 201,
        json: async () => {
          throw new SyntaxError("Invalid JSON");
        },
      })
    );

    const result = await submitPickupOrder(order, accessToken);

    expect(result.outcome).toBe("unknown");
  });

  it("rejects submission without an access token", async () => {
    const fetchMock = vi.fn();

    vi.stubGlobal("fetch", fetchMock);

    const result = await submitPickupOrder(order, "");

    expect(result.outcome).toBe("rejected");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
