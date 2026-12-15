export function createStaffOrderFixture({ collectionTracking = true } = {}) {
  const operator = "00000000-0000-4000-8000-000000000001";
  const profileId = "00000000-0000-4000-8000-000000000010";
  const assignedVendorIds = new Set([1, 3]);
  const fixtures = [
    { id: "ready", reference: "order-004", vendor_id: 1, status: "ready_for_pickup", created_at: "2026-11-30T02:00:00Z" },
    { id: "other", reference: "order-001", vendor_id: 2, status: "received", created_at: "2026-11-30T01:00:00Z" },
    { id: "done", reference: "order-001", vendor_id: 1, status: "collected", created_at: "2026-11-30T00:00:00Z" },
    { id: "new", reference: "order-002", vendor_id: 1, status: "received", created_at: "2026-11-30T00:30:00Z" },
    { id: "cooking", reference: "order-003", vendor_id: 1, status: "preparing", created_at: "2026-11-30T01:00:00Z" },
  ];
  const requests = [];

  // Exercise the production router and Supabase SDK with a local Auth/PostgREST HTTP double.
  async function handleSupabase(req, res) {
    const url = new URL(req.url, "http://localhost");
    const query = url.searchParams;
    const token = req.headers.authorization;
    requests.push({ url, token });
    function json(status, body) {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    }
    if (url.pathname === "/auth/v1/user") {
      if (token === "Bearer expired") return json(401, { message: "expired" });
      if (token === "Bearer rate-limited") return json(429, { message: "temporarily unavailable" });
      const id = token === "Bearer customer" ? "00000000-0000-4000-8000-000000000002" : operator;
      return json(200, { id });
    }
    if (url.pathname === "/rest/v1/profiles") {
      if (token === "Bearer profile-error") return json(403, { code: "42501", message: "permission denied" });
      const matches = query.get("auth_user_id") === "eq." + operator && query.get("role") === "eq.operator";
      return json(200, matches ? [{ id: profileId }] : []);
    }
    if (url.pathname === "/rest/v1/vendor_staff") {
      if (token === "Bearer db-error") return json(403, { code: "42501", message: "permission denied" });
      const assigned = [...assignedVendorIds].some(id => query.get("vendor_id") === "eq." + id)
        && query.get("profile_id") === "eq." + profileId;
      return json(200, assigned ? [{ vendor_id: Number(query.get("vendor_id").slice(3)) }] : []);
    }
    if (url.pathname === "/rest/v1/rpc/advance_staff_order_status" && req.method === "POST") {
      if (token === "Bearer order-error") return json(503, { code: "unavailable" });
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const { p_vendor_id, p_order_id, p_status } = JSON.parse(Buffer.concat(chunks).toString());
      const order = fixtures.find(row => row.vendor_id === p_vendor_id && row.id === p_order_id);
      if (!order || !assignedVendorIds.has(p_vendor_id) || token !== "Bearer employee") {
        return json(403, { code: "PT403", message: "Access denied" });
      }
      const next = { received: "preparing", preparing: "ready_for_pickup", ready_for_pickup: "collected" };
      if (next[order.status] !== p_status) return json(409, { code: "PT409", message: "Invalid transition" });
      order.status = p_status;
      if (p_status === "collected") order.collected_at = "2026-12-01T00:00:00Z";
      return json(200, { id: order.id, status: order.status });
    }
    if (url.pathname === "/rest/v1/staff_order_queue") {
      if (token === "Bearer order-error") return json(403, { code: "42501", message: "permission denied" });
      if (!collectionTracking && query.get("select")?.includes("collected_at")) {
        return json(400, { code: "42703", message: "Missing collection column" });
      }
      const vendor = Number(query.get("vendor_id")?.slice(3));
      const statuses = query.get("status")?.match(/^in\.\((.+)\)$/)?.[1].split(",") ?? [];
      let rows = fixtures.filter(row => row.vendor_id === vendor && statuses.includes(row.status));
      for (const bound of query.getAll("created_at")) {
        const time = Date.parse(bound.slice(bound.indexOf(".") + 1));
        rows = rows.filter(row => bound.startsWith("gte.") ? Date.parse(row.created_at) >= time : Date.parse(row.created_at) < time);
      }
      const descending = query.get("order") === "created_at.desc,id.desc";
      const direction = descending ? -1 : 1;
      rows.sort((a, b) => direction * (a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id)));
      const filters = query.getAll("or");
      const recent = filters.find(filter => filter.includes("status.neq.collected"));
      if (recent) {
        const since = recent.split("created_at.gte.")[1].split(",")[0];
        rows = rows.filter(row => row.status !== "collected" || row.created_at >= since ||
          row.collected_at >= since);
      }
      const cursor = filters.find(filter => filter.startsWith("(created_at."));
      if (cursor) {
        const operator = descending ? "lt" : "gt";
        const lastOrder = rows.find(row =>
          cursor === `(created_at.${operator}.${row.created_at},and(created_at.eq.${row.created_at},id.${operator}.${row.id}))`);
        if (!lastOrder) return json(400, { message: "Unknown cursor" });
        rows = rows.slice(rows.indexOf(lastOrder) + 1);
      }
      const page = rows.slice(0, 2);
      res.setHeader("content-range", `0-${page.length - 1}/${rows.length}`);
      const item = { item_no: 4, name: "Test soup", quantity: 2, unit_price_nzd: 7.51 };
      return json(200, page.map(row => ({
        ...row,
        order_items: row.id === "ready" ? [] : [{ ...item, unit_price_nzd: row.id === "cooking" ? 2.001 : item.unit_price_nzd }],
      })));
    }
    return json(404, { message: "unexpected test request" });
  }

  return { orders: fixtures, assignedVendorIds, requests, handleSupabase };
}
