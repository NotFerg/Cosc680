import { json, Router } from "express";

import supabase, { createUserClient } from "./lib/supabase.js";

import { createRequireAuth } from "./middleware/requireAuth.js";

import { createRequireCustomer } from "./middleware/requireCustomer.js";

import { createOrderRepository } from "./services/order.repository.js";

import { createOrderService } from "./services/order.service.js";

import { OrderValidationError } from "./validators/orderValidation.js";

const router = Router();

const requireAuth = createRequireAuth(supabase);

function attachOrderRepository(req, res, next) {
  const token = /^Bearer +(\S+)$/i.exec(req.headers.authorization)?.[1];

  if (!token) {
    return res.status(401).json({
      message: "Authentication required",
    });
  }

  const client = createUserClient(token);

  req.orderRepository = createOrderRepository(client);

  return next();
}

const requireCustomer = createRequireCustomer((userId, req) =>
  req.orderRepository.findProfileByAuthUserId(userId),
);

router.post(
  "/",
  requireAuth,
  attachOrderRepository,
  requireCustomer,
  json(),
  async (req, res) => {
    try {
      const submitOrder = createOrderService(req.orderRepository);

      const order = await submitOrder(req.body, req.auth.profileId);

      return res.status(201).json(order);
    } catch (error) {
      if (error instanceof OrderValidationError) {
        return res.status(error.status).json({
          message: error.message,
        });
      }

      return res.status(500).json({
        message: "Unable to confirm order submission",
      });
    }
  },
);

const ORDER_HISTORY_LIMIT = 50;

router.get(
  "/",
  (_req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    next();
  },
  requireAuth,
  attachOrderRepository,
  requireCustomer,
  async (req, res) => {
    try {
      const rows = await req.orderRepository.listCustomerOrders(
        req.auth.profileId,
        ORDER_HISTORY_LIMIT,
      );

      return res.json({
        orders: rows.map((order) => ({
          orderId: order.id,
          status: order.status,
          vendorName: order.vendor_name,
          createdAt: order.created_at,
        })),
      });
    } catch {
      return res.status(503).json({
        message: "We couldn't load your orders. Please try again.",
      });
    }
  },
);

const orderIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

router.get(
  "/:orderId",
  (_req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    next();
  },
  requireAuth,
  attachOrderRepository,
  requireCustomer,
  async (req, res) => {
    const { orderId } = req.params;
    const notFound = { message: "We couldn't find that order." };

    if (!orderIdPattern.test(orderId)) {
      return res.status(404).json(notFound);
    }

    try {
      const order = await req.orderRepository.findOrderDetails(
        orderId,
        req.auth.profileId,
      );

      if (!order) return res.status(404).json(notFound);

      const totalCents = order.order_items?.length
        ? order.order_items.reduce(
            (total, item) =>
              total + Math.round(item.unit_price_nzd * 100) * item.quantity,
            0,
          )
        : null;

      return res.json({
        orderId: order.id,
        status: order.status,
        vendorName: order.vendor_name,
        pickupAddress: order.pickup_address,
        estimatedPickupAt: order.estimated_pickup_at,
        totalCents,

        timestamps: {
          received: order.created_at,
          preparing: order.preparing_at,
          ready_for_pickup: order.ready_at,
          collected: order.collected_at,
        },
      });
    } catch {
      return res.status(503).json({
        message: "We couldn't load the order status. Please try again.",
      });
    }
  },
);

export default router;
