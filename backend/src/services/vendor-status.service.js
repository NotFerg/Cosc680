
const VALID_STATUSES = new Set([
  "open",
  "closed",
  "sold_out",
]);

export async function getVendorStatus(client, vendorId) {
  const { data, error } = await client
    .from("vendor_status")
    .select("vendor_id,status,updated_at")
    .eq("vendor_id", vendorId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) {
    return null;
  }

  if (!VALID_STATUSES.has(data.status)) {
    throw new Error("Invalid vendor status data.");
  }

  return {
    vendorId: data.vendor_id,
    status: data.status,
    updatedAt: data.updated_at,
  };
}

export async function updateVendorStatus(
  client,
  vendorId,
  changes,
) {
  const { data, error } = await client
    .from("vendor_status")
    .update({
      status: changes.status,
    })
    .eq("vendor_id", vendorId)
    .select("vendor_id,status,updated_at")
    .maybeSingle()
    .retry(false);

  if (error) {
    throw error;
  }

  if (!data) {
    return null;
  }

  if (
    data.vendor_id !== vendorId ||
    data.status !== changes.status
  ) {
    throw new Error(
      "The vendor status update could not be confirmed.",
    );
  }

  return {
    vendorId: data.vendor_id,
    status: data.status,
    updatedAt: data.updated_at,
  };
}
