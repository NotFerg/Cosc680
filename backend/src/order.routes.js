import { Router } from "express";

import supabase, {
  createUserClient,
} from "./lib/supabase.js";

import {
  createRequireAuth,
} from "./middleware/requireAuth.js";

import {
  createRequireCustomer,
} from "./middleware/requireCustomer.js";

import {
  createOrderRepository,
} from "./services/order.repository.js";

import {
  createOrderService,
} from "./services/order.service.js";

import {
  OrderValidationError,
} from "./validators/orderValidation.js";

const router = Router();

const requireAuth = createRequireAuth(supabase);

function attachOrderRepository(req, res, next) {
  const token = /^Bearer +(\S+)$/i.exec(
    req.headers.authorization,
  )?.[1];

  if (!token) {
    return res.status(401).json({
      message: "Authentication required",
    });
  }

  const client = createUserClient(token);

  req.orderRepository = createOrderRepository(client);

  return next();
}

const requireCustomer = createRequireCustomer(
  (userId, req) =>
    req.orderRepository.findProfileByAuthUserId(userId),
);

router.post(
  "/",
  requireAuth,
  attachOrderRepository,
  requireCustomer,
  async (req, res) => {
    try {
      const submitOrder = createOrderService(
        req.orderRepository,
      );

      const order = await submitOrder(
        req.body,
        req.auth.profileId,
      );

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

export default router;
