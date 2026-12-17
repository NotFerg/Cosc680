import { randomUUID } from "node:crypto";
import { createStaffOrderFixture } from "./staff-order-fixture.js";

export function createOrderStatusFixture() {
  const staff = createStaffOrderFixture();
  const profiles = new Map([
    ["customer-a", { id: "00000000-0000-4000-8000-000000000021", auth_user_id: "00000000-0000-4000-8000-000000000002", role: "customer" }],
    ["customer-b", { id: "00000000-0000-4000-8000-000000000022", auth_user_id: "00000000-0000-4000-8000-000000000003", role: "customer" }],
    ["employee", { id: "00000000-0000-4000-8000-000000000010", auth_user_id: "00000000-0000-4000-8000-000000000001", role: "operator" }],
  ]);
  staff.orders.length = 0;
  const pickupReads = [];
  let failPickupReads = false;

  function json(res, status, body, headers) {
    res.writeHead(status, { "content-type": "application/json", ...headers });
    res.end(JSON.stringify(body));
  }

  async function handleSupabase(req, res) {
    const url = new URL(req.url, "http://localhost");
    const query = url.searchParams;
    const profile = profiles.get(req.headers.authorization?.replace(/^Bearer /, ""));
    switch (url.pathname) {
      case "/auth/v1/user":
        return profile
          ? json(res, 200, { id: profile.auth_user_id, aud: "authenticated", role: "authenticated" })
          : json(res, 401, { message: "Invalid fixture session" });
      case "/rest/v1/profiles":
        return json(res, 200, profile && query.get("auth_user_id") === "eq." + profile.auth_user_id
          && (!query.has("role") || query.get("role") === "eq." + profile.role) ? [profile] : []);
      case "/rest/v1/vendors":
        return json(res, 200, [{ id: 1, name: "Fixture Food Truck", is_published: true }]);
      case "/rest/v1/vendor_status":
        return json(res, 200, [{ vendor_id: 1, status: "open" }]);
      case "/rest/v1/menu_items":
        return json(res, 200, [{ vendor_id: 1, item_no: 4, name: "Test soup", price_nzd: 7.51, is_available: true }]);
      case "/rest/v1/pickup_orders": {
        pickupReads.push({ order: query.get("id"), customer: query.get("customer_id"), select: query.get("select") });
        if (failPickupReads) return json(res, 503, { message: "private fixture database error" });
        if (!query.has("id")) {
          const rows = staff.orders
            .filter(order => query.get("customer_id") === "eq." + order.customer_id && profile?.id === order.customer_id)
            .sort((a, b) => b.created_at.localeCompare(a.created_at))
            .slice(0, Number(query.get("limit") ?? Infinity));
          return json(res, 200, rows.map(row => ({
            id: row.id, status: row.status, vendor_name: "Fixture Food Truck", created_at: row.created_at,
          })));
        }
        const row = staff.orders.find(order => query.get("id") === "eq." + order.id &&
          query.get("customer_id") === "eq." + order.customer_id && profile?.id === order.customer_id);
        return json(res, 200, row ? [{
          id: row.id,
          status: row.status,
          vendor_name: "Fixture Food Truck",
          pickup_address: "328 Tuam St",
          estimated_pickup_at: "2026-12-12T04:25:00Z",
          created_at: row.created_at,
          preparing_at: row.status === "received" ? null : "2026-12-12T04:17:00Z",
          ready_at: ["ready_for_pickup", "collected"].includes(row.status) ? "2026-12-12T04:24:00Z" : null,
          collected_at: row.status === "collected" ? "2026-12-12T04:28:00Z" : null,
          order_items: row.order_items,
        }] : []);
      }
      case "/rest/v1/rpc/create_pickup_order": {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const args = JSON.parse(Buffer.concat(chunks).toString());
        if (profile?.role !== "customer" || args.p_customer_id !== profile.id
            || args.p_vendor_id !== 1 || args.p_items[0]?.item_no !== 4
            || args.p_items[0]?.quantity !== 2 || args.p_items[0]?.unit_price_nzd !== 7.51) {
          return json(res, 403, { message: "Unexpected order fixture input" });
        }
        const row = {
          id: randomUUID(), customer_id: profile.id, vendor_id: 1, status: "received",
          created_at: "2026-12-12T04:15:00Z",
          order_items: args.p_items.map(({ quantity, unit_price_nzd }) => ({ quantity, unit_price_nzd })),
          reference: "order-" + String(staff.orders.length + 1).padStart(3, "0"),
        };
        staff.orders.push(row);
        return json(res, 200, { orderId: row.id, status: row.status });
      }
      case "/rest/v1/staff_order_queue":
        if (!staff.orders.length) return json(res, 200, [], { "content-range": "*/0" });
        return staff.handleSupabase(req, res);
      default:
        return staff.handleSupabase(req, res);
    }
  }

  return { handleSupabase, pickupReads, setPickupReadFailure: value => { failPickupReads = value; } };
}
