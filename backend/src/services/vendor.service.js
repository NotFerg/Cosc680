import supabase from "../lib/supabase.js";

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
