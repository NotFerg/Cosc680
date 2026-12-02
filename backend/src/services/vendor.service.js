import supabase from "../lib/supabase.js";

const vendorStatuses = new Set(["open", "closed", "sold_out"]);

function mapCoordinate(value, limit) {
  if (typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value)) {
    value = Number(value);
  }

  return Number.isFinite(value) && Math.abs(value) <= limit ? value : null;
}

export async function listVendorsForMap() {
  const { data, error } = await supabase
    .from("vendors")
    .select("id,name,vendor_locations(latitude,longitude,location_label),vendor_status(status)")
    .eq("is_published", true)
    .order("id");

  if (error) {
    throw error;
  }

  const vendors = [];
  for (const row of data) {
    const location = row.vendor_locations;
    const latitude = mapCoordinate(location?.latitude, 90);
    const longitude = mapCoordinate(location?.longitude, 180);
    if (latitude === null || longitude === null) {
      continue;
    }

    const status = row.vendor_status?.status;
    vendors.push({
      id: row.id,
      name: row.name,
      location: { latitude, longitude, label: location.location_label ?? null },
      status: vendorStatuses.has(status) ? status : null,
    });
  }

  return vendors;
}

// Get vendor menu of a single vendor
export async function listVendors() {
  const query = supabase
    .from("vendors")
    .select("id,name")
    .eq("is_published", true);
  const { data, error } = await query;
  if (error) {
    throw error;
  }
  return data;
}

export async function listVendor(vendorId) {
  const query = supabase
    .from("vendors")
    .select("id,name,cuisine,description")
    .eq("is_published", true)
    .eq("id", vendorId)
    .maybeSingle();
  const { data, error } = await query;
  if (error) {
    throw error;
  }
  return data;
}
