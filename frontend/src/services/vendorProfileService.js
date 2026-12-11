
export class VendorProfileRequestError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export async function fetchVendorProfile(vendorId, token, signal) {
  const base = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

  const url = `${base}/api/vendors/${encodeURIComponent(vendorId)}/profile`;

  const timeout = AbortSignal.timeout(15000);

  const response = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    signal: signal
      ? AbortSignal.any([signal, timeout])
      : timeout,
    cache: "no-store",
  });

  const result = await response.json().catch(() => null);

  if (!response.ok) {
    throw new VendorProfileRequestError(
      typeof result?.message === "string"
        ? result.message
        : "Could not load the vendor profile.",
      response.status,
    );
  }

  if (
    !Number.isInteger(result?.id) ||
    result.id !== Number(vendorId) ||
    typeof result.name !== "string" ||
    typeof result.cuisine !== "string" ||
    typeof result.description !== "string" ||
    !Array.isArray(result.businessHours)
  ) {
    throw new Error("The vendor profile response could not be confirmed.");
  }

  return result;
}
