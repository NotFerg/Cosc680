import { getVendorMenu } from "./services/menu.service.js";
import { Router } from "express";
const router = Router();

// Fetches route to get menu of single vendor
router.get("/:vendorId/menu", async (req, res) => {
  if (
    !/^\d+$/.test(req.params.vendorId) ||
    Number(req.params.vendorId) > 2147483647
  ) {
    return res.status(400).json({ message: "Vendor ID must be an integer" });
  } else {
    try {
      const items = await getVendorMenu(req.params.vendorId);
      res.status(200).json(items);
    } catch (e) {
      console.error("Failed to load vendor menu", {
        vendorId: req.params.vendorId,
        error,
        e,
      });
      res.status(500).json({ message: "Could not load the vendor menu" });
    }
  }
});

export default router;
