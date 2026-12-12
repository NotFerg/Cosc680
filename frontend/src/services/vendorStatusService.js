
const VALID_STATUSES = new Set([
  "open",
  "closed",
  "sold_out",
]);

export class VendorStatusRequestError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "VendorStatusRequestError";
    this.status = status;
  }
}

async function requestVendorStatus(
  vendorId,
  token,
  { method = "GET", body, signal } = {},
) {
  const base = (
    import.meta.env.VITE_API_BASE_URL ?? ""
  ).replace(/\/$/, "");

  const url =
    `${base}/api/vendors/${encodeURIComponent(vendorId)}/status`;

  const timeout = AbortSignal.timeout(15000);

  const response = await fetch(url, {
    method,

    headers: {
      Authorization: `Bearer ${token}`,
      ...(body !== undefined
        ? { "Content-Type": "application/json" }
        : {}),
    },

    body: body !== undefined
      ? JSON.stringify(body)
      : undefined,

    signal: signal
      ? AbortSignal.any([signal, timeout])
      : timeout,

    cache: "no-store",
  });

  const result = await response.json().catch(() => null);

  if (!response.ok) {
    throw new VendorStatusRequestError(
      typeof result?.message === "string"
        ? result.message
        : "Could not process the vendor status request.",
      response.status,
    );
  }

  if (
    result?.vendorId !== Number(vendorId) ||
    !VALID_STATUSES.has(result.status) ||
    typeof result.updatedAt !== "string" ||
    !Number.isFinite(Date.parse(result.updatedAt))
  ) {
    throw new Error(
      "The vendor status response could not be confirmed.",
    );
  }

  return result;
}

export function fetchVendorStatus(
  vendorId,
  token,
  signal,
) {
  return requestVendorStatus(vendorId, token, {
    signal,
  });
}

export async function saveVendorStatus(
  vendorId,
  token,
  status,
) {
  const result = await requestVendorStatus(
    vendorId,
    token,
    {
      method: "PATCH",
      body: { status },
    },
  );

  if (result.status !== status) {
    throw new Error(
      "The vendor status update could not be confirmed.",
    );
  }

  return result;
}
