import supabase from "../lib/supabase.js";

export async function getVendorMenu(vendorId) {
  const query = supabase
    .from("menu_items")
    .select("item_no,name,price_cents,is_available")
    .eq("vendor_id", vendorId);
  const { data, error } = await query;
  if (error) {
    throw error;
  }
  return data;
}
