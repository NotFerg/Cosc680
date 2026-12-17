
import { json, Router } from "express";

import {
  requireVendorOperator,
} from "./middleware/requireVendorOperator.js";

import {
  getVendorStatus,
  updateVendorStatus,
} from "./services/vendor-status.service.js";

import {
  validateVendorStatusChange,
} from "./validators/vendorStatusValidation.js";

const router = Router();

const parseJson = json({ limit: "1kb" });

function invalidJson(error, _req, res, next) {
  if (error.status >= 400 && error.status < 500) {
    return res.status(error.status).json({
      message: "Provide a valid JSON status object",
    });
  }

  return next(error);
}

// GET current vendor status.

router.get(
  "/:vendorId/status",
  requireVendorOperator,
  async (req, res) => {
    const { client, vendorId } = req.vendorAccess;

    try {
      const status = await getVendorStatus(
        client,
        vendorId,
      );

      if (!status) {
        return res.status(404).json({
          message: "Vendor status not found",
        });
      }

      return res.status(200).json(status);

    } catch {
      return res.status(503).json({
        message: "Could not load vendor status",
      });
    }
  },
);

// PATCH vendor status.

router.patch(
  "/:vendorId/status",
  requireVendorOperator,
  parseJson,
  invalidJson,
  async (req, res) => {
    const { client, vendorId } = req.vendorAccess;

    const { changes, message } =
      validateVendorStatusChange(req.body);

    if (!changes) {
      return res.status(400).json({ message });
    }

    try {
      const status = await updateVendorStatus(
        client,
        vendorId,
        changes,
      );

      if (!status) {
        return res.status(404).json({
          message: "Vendor status not found or unavailable",
        });
      }

      return res.status(200).json(status);

    } catch (error) {
      if (error?.code === "23514") {
        return res.status(400).json({
          message: "Invalid vendor status",
        });
      }

      if (error?.code === "42501") {
        return res.status(403).json({
          message: "Staff access to this vendor is required",
        });
      }

      return res.status(503).json({
        message: "Could not confirm the vendor status update",
      });
    }
  },
);

export default router;
