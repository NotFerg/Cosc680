export async function listStaffMenu(client, vendorId) {
  const items = [];
  let lastItemNo = 0;
  while (true) {
    const { data, count, error } = await client.from("menu_items")
      .select("item_no,name,description,price_nzd,is_available", { count: "exact" })
      .eq("vendor_id", vendorId)
      .gt("item_no", lastItemNo)
      .order("item_no")
      .limit(500);
    if (error) throw error;
    items.push(...data);
    if (!data.length || data.length >= count) return items;
    lastItemNo = data.at(-1).item_no;
  }
}

export function createStaffMenuItem(client, vendorId, changes) {
  return client.rpc("create_staff_menu_item", {
    p_vendor_id: vendorId,
    p_name: changes.name,
    p_price_nzd: changes.price_nzd,
    p_description: changes.description ?? null,
  }).retry(false);
}

export function updateStaffMenuItem(client, vendorId, itemNo, changes) {
  return client.rpc("update_staff_menu_item", {
    p_vendor_id: vendorId,
    p_item_no: itemNo,
    p_changes: changes,
  }).retry(false);
}
