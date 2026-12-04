const activeStatuses = ["received", "preparing", "ready_for_pickup"];

function toCents(priceNzd) {
  if (typeof priceNzd !== "number" || !Number.isFinite(priceNzd) || priceNzd < 0) return null;
  const cents = Math.round(priceNzd * 100);
  return Number.isSafeInteger(cents) && cents / 100 === priceNzd ? cents : null;
}

function formatOrder(order) {
  const items = order.order_items.map(item => ({
    id: item.item_no,
    name: item.name ?? null,
    quantity: item.quantity,
    unitPriceCents: toCents(item.unit_price_nzd),
  }));
  const priced = items.length > 0 && items.every(item =>
    item.unitPriceCents !== null && Number.isSafeInteger(item.quantity) && item.quantity > 0);
  const total = priced ? items.reduce((sum, item) => sum + item.quantity * item.unitPriceCents, 0) : null;
  return {
    id: order.id,
    reference: order.reference,
    status: order.status,
    receivedAt: order.created_at,
    items,
    totalCents: Number.isSafeInteger(total) ? total : null,
    currency: "NZD",
  };
}

export async function listStaffOrders(client, vendorId, list) {
  const ascending = list === "active";
  const statuses = ascending ? activeStatuses : ["collected"];
  const cursorOperator = ascending ? "gt" : "lt";
  // A stable tie-breaker is needed when a large queue spans PostgREST pages.
  const orders = [];
  let last;
  while (true) {
    let query = client.from("staff_order_queue")
      .select("id,reference,status,created_at,order_items", { count: "exact" })
      .eq("vendor_id", vendorId)
      .in("status", statuses)
      .order("created_at", { ascending })
      .order("id", { ascending })
      .limit(500);
    if (last) {
      query = query.or(`created_at.${cursorOperator}.${last.created_at},and(created_at.eq.${last.created_at},id.${cursorOperator}.${last.id})`);
    }
    const { data, count, error } = await query;
    if (error) throw error;
    orders.push(...data.map(formatOrder));
    if (!data.length || data.length >= count) return orders;
    last = data.at(-1);
  }
}
