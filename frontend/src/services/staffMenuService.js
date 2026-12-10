export class StaffMenuRequestError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export function createStaffMenuSource(vendorId, token) {
  const base = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");
  const url = `${base}/api/vendors/${encodeURIComponent(vendorId)}/staff-menu`;

  async function request(suffix, method, { body, signal } = {}) {
    const headers = { Authorization: `Bearer ${token}` };
    if (body) headers["Content-Type"] = "application/json";
    const timeout = AbortSignal.timeout(15000);
    const response = await fetch(url + suffix, {
      method,
      headers,
      body: body && JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      cache: "no-store",
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) {
      throw new StaffMenuRequestError(
        typeof result?.message === "string" ? result.message : "The menu request failed.",
        response.status,
      );
    }
    if (method === "GET" ? !Array.isArray(result) : !Number.isInteger(result?.item_no)) {
      throw new Error("The menu response could not be confirmed.");
    }
    return result;
  }

  return {
    list: (signal) => request("", "GET", { signal }),
    create: (body) => request("", "POST", { body }),
    update: (itemNo, body) => request(`/${encodeURIComponent(itemNo)}`, "PATCH", { body }),
  };
}
