
export async function getVendorProfile(client, vendorId) {
  // Read basic vendor information.
  const { data: vendor, error: vendorError } = await client
    .from("vendors")
    .select("id,name,cuisine,description,image_path")
    .eq("id", vendorId)
    .maybeSingle();

  if (vendorError) throw vendorError;
  if (!vendor) return null;

  // Read vendor location.
  const { data: location, error: locationError } = await client
    .from("vendor_locations")
    .select("latitude,longitude,location_label")
    .eq("vendor_id", vendorId)
    .maybeSingle();

  if (locationError) throw locationError;

  // Read weekly business hours.
  const { data: businessHours, error: hoursError } = await client
    .from("vendor_business_hours")
    .select("day_of_week,opening_time,closing_time,is_closed")
    .eq("vendor_id", vendorId)
    .order("day_of_week");

  if (hoursError) throw hoursError;

  // Generate the public image URL.
  const imageUrl = vendor.image_path
    ? client.storage
        .from("vendor-images")
        .getPublicUrl(vendor.image_path).data.publicUrl
    : null;

  // Construct the profile response.
  return {
    id: vendor.id,
    name: vendor.name,
    cuisine: vendor.cuisine,
    description: vendor.description,
    imagePath: vendor.image_path,
    imageUrl,
    location: location
      ? {
          latitude: Number(location.latitude),
          longitude: Number(location.longitude),
          label: location.location_label,
        }
      : null,
    businessHours: businessHours.map((hours) => ({
      dayOfWeek: hours.day_of_week,
      openingTime: hours.opening_time,
      closingTime: hours.closing_time,
      isClosed: hours.is_closed,
    })),
  };
}

export function updateVendorProfile(client, vendorId, changes) {
  const args = {
    p_vendor_id: vendorId,
    p_name: changes.name,
    p_cuisine: changes.cuisine,
    p_description: changes.description,
    p_business_hours: changes.businessHours,
    p_image_path: changes.imagePath ?? null,
  };
  if (changes.location) {
    return client.rpc("update_vendor_profile_with_location", {
      ...args,
      p_location: changes.location,
    }).retry(false);
  }

  return client.rpc("update_vendor_profile", args).retry(false);
}
