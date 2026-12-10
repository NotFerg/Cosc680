export class VendorUnavailableError extends Error {}

function vendorsUrl() {
  const base = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");
  return `${base}/api/vendors`;
}

async function fetchVendorResource(vendorId, suffix, signal) {
  const response = await fetch(
    `${vendorsUrl()}/${encodeURIComponent(vendorId)}${suffix}`,
    {
      signal,
      cache: "no-store",
    },
  );
  if (response.status === 404) {
    throw new VendorUnavailableError("Vendor unavailable.");
  }
  if (!response.ok) {
    throw new Error(
      `Could not load vendor information (HTTP ${response.status}).`,
    );
  }

  return response.json();
}

export async function fetchVendorDetails(vendorId, signal) {
  const details = await fetchVendorResource(vendorId, "", signal);
  if (
    details?.id !== Number(vendorId) ||
    typeof details.name !== "string" ||
    !details.name.trim()
  ) {
    throw new Error("Invalid vendor details response.");
  }
  return details;
}

export async function fetchVendorMenu(vendorId, signal) {
  const menu = await fetchVendorResource(vendorId, "/menu", signal);
  if (!Array.isArray(menu)) throw new Error("Invalid vendor menu response.");
  return menu;
}

export async function fetchVendors() {
  const response = await fetch(vendorsUrl());
  if (!response.ok) {
    throw new Error(
      `Could not load vendor information (HTTP ${response.status}).`,
    );
  }

  return response.json();
}

