
import { json, Router } from "express";
import { requireVendorOperator } from "./middleware/requireVendorOperator.js";
import {
  getVendorProfile,
  updateVendorProfile,
} from "./services/vendor-profile.service.js";
import {
  validateVendorProfileChanges,
} from "./validators/vendorProfileValidation.js";

const router = Router();

const parseJson = json({ limit: "16kb" });

const saveErrors = new Map([
  ["PT400", [400, "Check the vendor profile fields"]],
  ["PT403", [403, "Staff access to this vendor is required"]],
  ["42501", [403, "Staff access to this vendor is required"]],
  ["23514", [400, "Vendor profile data violates validation rules"]],
]);

function invalidJson(error, _req, res, next) {
  if (error.status >= 400 && error.status < 500) {
    return res.status(error.status).json({
      message: "Provide a valid JSON vendor profile",
    });
  }

  return next(error);
}

// GET vendor profile.

router.get("/:vendorId/profile", requireVendorOperator, async (req, res) => {
  const { client, vendorId } = req.vendorAccess;

  try {
    const profile = await getVendorProfile(client, vendorId);

    if (!profile) {
      return res.status(404).json({
        message: "Vendor profile not found",
      });
    }

    return res.json(profile);
  } catch {
    return res.status(503).json({
      message: "Could not load the vendor profile",
    });
  }
});

// PATCH vendor profile.

router.patch(
  "/:vendorId/profile",
  requireVendorOperator,
  parseJson,
  invalidJson,
  async (req, res) => {
    const { client, vendorId } = req.vendorAccess;

    // Validate request fields.

    const { changes, message } =
      validateVendorProfileChanges(req.body, vendorId);

    if (!changes) {
      return res.status(400).json({ message });
    }

    try {
      // Verify a new image reference before saving.

      if (changes.imagePath) {
        const { data: exists, error: imageError } =
          await client.storage
            .from("vendor-images")
            .exists(changes.imagePath);

        if (imageError) {
          return res.status(503).json({
            message: "Could not verify the vendor image",
          });
        }

        if (!exists) {
          return res.status(400).json({
            message: "The selected vendor image does not exist",
          });
        }
      }

      // Save profile, business hours and any location change atomically.

      const { data, error } = await updateVendorProfile(
        client,
        vendorId,
        changes,
      );

      const failure = saveErrors.get(error?.code);

      if (failure) {
        const [status, failureMessage] = failure;

        return res.status(status).json({
          message: failureMessage,
        });
      }

      // Confirm the updated vendor identifier.

      if (!error && data === vendorId) {
        return res.status(200).json({
          id: vendorId,
          message: "Vendor profile saved successfully",
        });
      }
    } catch {
      // A lost response can leave the save outcome unknown.
    }

    return res.status(503).json({
      message: "Could not confirm the vendor profile save",
    });
  },
);

export default router;
