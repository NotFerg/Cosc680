export async function fetchVendorMenu(vendorId) {
  const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");
  const response = await fetch(`${apiBaseUrl}/api/vendors/${encodeURIComponent(vendorId)}/menu`);
  if (!response.ok) {
    throw new Error(`Could not load the menu (HTTP ${response.status}).`);
  }

  return response.json();
}

export async function fetchVendors() {
  const response = await fetch(`/api/vendors`);
  if (!response.ok) {
    throw new Error(`Could not load the menu (HTTP ${response.status}).`);
  }

  return response.json();
}
