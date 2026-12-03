function isMapVendor(vendor) {
  const location = vendor?.location;
  return (
    Number.isInteger(vendor?.id) &&
    vendor.id >= 0 &&
    vendor.id <= 2147483647 &&
    typeof vendor.name === "string" &&
    vendor.name.trim().length > 0 &&
    Number.isFinite(location?.latitude) &&
    Math.abs(location.latitude) <= 90 &&
    Number.isFinite(location.longitude) &&
    Math.abs(location.longitude) <= 180
  );
}

export async function fetchVendorMap({ signal } = {}) {
  const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");
  const response = await fetch(`${apiBaseUrl}/api/vendors/map`, { signal });
  if (!response.ok) {
    throw new Error(`Could not load vendor map data (HTTP ${response.status}).`);
  }

  const vendors = await response.json();
  if (!Array.isArray(vendors)) {
    throw new Error("Vendor map data has an unexpected format.");
  }

  const usableVendors = vendors.filter(isMapVendor);
  if (vendors.length > 0 && usableVendors.length === 0) {
    throw new Error("Vendor map data contains no usable records.");
  }

  return usableVendors;
}
