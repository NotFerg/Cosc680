import { json, Router } from "express";
import { requireVendorOperator } from "./middleware/requireVendorOperator.js";
import { listStaffOrders } from "./services/staff-orders.service.js";

const router = Router();

router.get("/:vendorId/orders", requireVendorOperator, async (req, res) => {
  const { client, vendorId } = req.vendorAccess;
  const list = req.query.list ?? "active";
  if (!["active", "completed", "dashboard"].includes(list)) {
    return res.status(400).json({ message: "Choose the active, completed or dashboard order list" });
  }
  const { date } = req.query;
  if (date !== undefined && (list !== "dashboard" || typeof date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date)) {
    return res.status(400).json({ message: "Choose a valid dashboard date (YYYY-MM-DD)" });
  }
  try {
    const orders = await listStaffOrders(client, vendorId, list, req.query.history === "1", date);
    return res.json(orders);
  } catch {
    return res.status(503).json({ message: "Could not load staff orders" });
  }
});

const acceptedStatuses = new Set(["received", "preparing", "ready_for_pickup", "collected"]);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function invalidStatusBody(error, _req, res, next) {
  if (error.status >= 400 && error.status < 500) {
    return res.status(error.status).json({ message: "Provide a JSON object containing the new status" });
  }
  return next(error);
}

router.patch("/:vendorId/orders/:orderId/status", requireVendorOperator, json({ limit: "4kb" }), invalidStatusBody, async (req, res) => {
  const { client, vendorId } = req.vendorAccess;
  const { orderId } = req.params;
  const status = req.body?.status;
  if (!uuid.test(orderId) || !acceptedStatuses.has(status) || Object.keys(req.body).length !== 1) {
    return res.status(400).json({ message: "A valid order ID and status are required" });
  }
  try {
    const { data, error } = await client.rpc("advance_staff_order_status", {
      p_vendor_id: vendorId, p_order_id: orderId, p_status: status,
    });
    if (error?.code === "PT403") return res.status(403).json({ message: "Staff access to this order is required" });
    if (error?.code === "PT409") return res.status(409).json({ message: "Order cannot advance to that status" });
    if (error || data?.id !== orderId.toLowerCase() || data?.status !== status) {
      throw new Error("Unconfirmed update");
    }
    return res.json({ id: data.id, status: data.status });
  } catch {
    return res.status(503).json({ message: "Could not confirm the order update" });
  }
});

export default router;
