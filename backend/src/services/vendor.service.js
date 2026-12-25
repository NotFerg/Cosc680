import supabase from "../lib/supabase.js";

const vendorStatuses = new Set(["open", "closed", "sold_out"]);
const optionalDetailTimeoutMs = 3000;

function normalizeVendorStatus(status) {
  return vendorStatuses.has(status) ? status : null;
}

const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const today = new Date().toLocaleDateString("en-US", {
  weekday: "short",
  timeZone: "Pacific/Auckland",
});

const dayOfWeek = days.indexOf(today) + 1;

async function readOptionalDetail(query, field, vendorId, timeoutMs) {
  try {
    const { data, error } = await query
      .abortSignal(AbortSignal.timeout(timeoutMs))
      .maybeSingle();
    if (error) throw error;
    return data;
  } catch (error) {
    console.warn("Could not load optional vendor detail", {
      field,
      vendorId,
      code: error?.code,
    });
    return null;
  }
}

async function readWaitEstimate(vendorId, status, isCurrent, timeoutMs) {
  const estimate = await readOptionalDetail(
    supabase
      .from("wait_estimates")
      .select("vendor_id,minutes,updated_at")
      .eq("vendor_id", vendorId),
    "estimatedWaitMinutes",
    vendorId,
    timeoutMs,
  );
  if (
    estimate?.vendor_id !== Number(vendorId) ||
    !Number.isSafeInteger(estimate.minutes) ||
    estimate.minutes < 0
  ) {
    return null;
  }

  if (!isCurrent) return estimate.minutes;
  const rawTimestamp = estimate.updated_at;
  if (
    typeof rawTimestamp !== "string" ||
    !/T.*(?:Z|[+-]\d{2}:\d{2})$/.test(rawTimestamp)
  )
    return null;
  const updatedAt = Date.parse(rawTimestamp);
  if (!Number.isFinite(updatedAt)) return null;

  return isCurrent({ updatedAt, status }) === true ? estimate.minutes : null;
}

export function createVendorDetailReader({
  isWaitEstimateCurrent,
  timeoutMs = optionalDetailTimeoutMs,
} = {}) {
  return async function readVendorDetail(vendorId) {
    const vendor = await listVendor(vendorId);
    if (!vendor) return null;

    const statusRow = await readOptionalDetail(
      supabase.from("vendor_status").select("status").eq("vendor_id", vendorId),
      "status",
      vendorId,
      timeoutMs,
    );
    const status = normalizeVendorStatus(statusRow?.status);

    const location = await readOptionalDetail(
      supabase
        .from("vendor_locations")
        .select("location_label")
        .eq("vendor_id", vendorId),
      "location_label",
      vendorId,
      timeoutMs,
    );

    // Enable the optional read only once the producer and freshness policy are approved.
    // const estimatedWaitMinutes = isWaitEstimateCurrent
    //   ? await readWaitEstimate(vendorId, status, isWaitEstimateCurrent, timeoutMs)
    //   : null;

    //Temporarily removed old freshness policy
    const estimatedWaitMinutes = await readWaitEstimate(
      vendorId,
      status,
      isWaitEstimateCurrent,
      timeoutMs,
    );

    const operatingHours = await readOptionalDetail(
      supabase
        .from("vendor_business_hours")
        .select("opening_time, closing_time, is_closed")
        .eq("vendor_id", vendorId)
        .eq("day_of_week", dayOfWeek),
      "operatingHours",
      vendorId,
      timeoutMs,
    );

    return {
      ...vendor,
      status,
      estimatedWaitMinutes,
      location_label: location?.location_label ?? null,
      operatingHours,
    };
  };
}

function mapCoordinate(value, limit) {
  if (typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value)) {
    value = Number(value);
  }

  return Number.isFinite(value) && Math.abs(value) <= limit ? value : null;
}

export async function listVendorsForMap() {
  const { data, error } = await supabase
    .from("vendors")
    .select(
      "id,name,vendor_locations(latitude,longitude,location_label),vendor_status(status)",
    )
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
      status: normalizeVendorStatus(status),
    });
  }

  return vendors;
}

// Get vendor menu of a single vendor
export async function listVendors() {
  const query = supabase
    .from("vendors")
    .select("id,name,image_path,vendor_status(status)")
    .eq("is_published", true);
  const { data, error } = await query;
  if (error) {
    throw error;
  }
  return data.map(({ vendor_status, ...vendor }) => ({
    ...vendor,
    status: normalizeVendorStatus(vendor_status?.status),
    imageUrl: vendor.image_path
      ? supabase.storage.from("vendor-images").getPublicUrl(vendor.image_path)
          .data.publicUrl
      : null,
  }));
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
