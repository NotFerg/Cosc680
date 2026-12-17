const activeStatuses = ["received", "preparing", "ready_for_pickup"];
const statusesByList = {
  active: activeStatuses,
  completed: ["collected"],
  dashboard: [...activeStatuses, "collected"],
};

function toCents(priceNzd) {
  if (typeof priceNzd !== "number" || !Number.isFinite(priceNzd) || priceNzd < 0) return null;
  const cents = Math.round(priceNzd * 100);
  return Number.isSafeInteger(cents) && cents / 100 === priceNzd ? cents : null;
}

function formatOrder(order, list) {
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
    ...(list === "dashboard" && {
      customerName: order.customer_name ?? null,
      customerEmail: order.customer_email ?? null,
      customerPhone: order.customer_phone ?? null,
      collectedAt: order.collected_at ?? null,
    }),
    items,
    totalCents: Number.isSafeInteger(total) ? total : null,
    currency: "NZD",
  };
}

const aucklandHour = new Intl.DateTimeFormat("en-NZ", {
  timeZone: "Pacific/Auckland", hour: "2-digit", hourCycle: "h23",
});

function aucklandMidnight(utcDate) {
  // Noon UTC on the previous day is 00:00 NZST or 01:00 NZDT.
  // Resolve each boundary independently because the clocks can change mid-day.
  const anchor = utcDate - 12 * 3600000;
  return new Date(anchor - Number(aucklandHour.format(anchor)) * 3600000).toISOString();
}

export async function listStaffOrders(client, vendorId, list, history = false, date) {
  const start = date && aucklandMidnight(Date.parse(date));
  const end = date && aucklandMidnight(Date.parse(date) + 86400000);
  const ascending = list !== "completed";
  const statuses = statusesByList[list];
  const fields = "id,reference,status,created_at,order_items";
  let contacts = list === "dashboard";
  let tracking = list === "dashboard";
  // Include the entire Auckland business day even on a 25-hour DST day.
  // Exact calendar boundaries are applied when calculating the cards.
  const since = new Date(Date.now() - 26 * 60 * 60 * 1000).toISOString();
  const cursorOperator = ascending ? "gt" : "lt";
  // A stable tie-breaker is needed when a large queue spans PostgREST pages.
  const orders = [];
  let last;
  while (true) {
    let query = client.from("staff_order_queue")
      .select(fields + (tracking ? ",collected_at" : "") + (contacts ? ",customer_name,customer_phone,customer_email" : ""), { count: "exact" })
      .eq("vendor_id", vendorId)
      .in("status", statuses)
      .order("created_at", { ascending })
      .order("id", { ascending })
      .limit(500);
    if (date) {
      query = query.gte("created_at", start).lt("created_at", end);
    } else if (tracking && !history) {
      query = query.or([
        "status.neq.collected",
        "created_at.gte." + since,
        "collected_at.gte." + since,
      ].join(","));
    }
    if (last) {
      query = query.or(`created_at.${cursorOperator}.${last.created_at},and(created_at.eq.${last.created_at},id.${cursorOperator}.${last.id})`);
    }
    const { data, count, error } = await query;
    // Pre-migration installations lack the two collection columns.
    if (contacts && !last && error?.code === "42703") {
      contacts = false;
      continue;
    }
    if (tracking && !last && error?.code === "42703") {
      tracking = false;
      continue;
    }
    if (error) throw error;
    orders.push(...data.map(order => formatOrder(order, list)));
    if (!data.length || data.length >= count) return orders;
    last = data.at(-1);
  }
}
