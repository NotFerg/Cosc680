import supabase from "../lib/supabase.js";

// Get vendor menu of a single vendor
export async function getVendorMenu(vendorId) {
  const query = supabase
    .from("menu_items")
    .select("item_no,name,price_nzd,is_available,description")
    .eq("vendor_id", vendorId);
  const { data, error } = await query;
  if (error) {
    throw error;
  }
  return data;
}
