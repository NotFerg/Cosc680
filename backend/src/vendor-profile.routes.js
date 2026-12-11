
import { Router } from "express";
import { requireVendorOperator } from "./middleware/requireVendorOperator.js";
import { getVendorProfile } from "./services/vendor-profile.service.js";

const router = Router();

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
    // Report read failures without leaking database details.
    return res.status(503).json({
      message: "Could not load the vendor profile",
    });
  }
});

export default router;
