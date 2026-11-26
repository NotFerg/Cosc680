import { getVendorMenu } from "./services/menu.service.js";
import { Router } from "express";
const router = Router();

// Fetches route to get menu of single vendor
router.get("/:vendorId/menu", async (req, res) => {
  if (!/^\d+$/.test(req.params.vendorId)) {
    return res.status(400).json({ message: "Vendor ID must be an integer" });
  } else {
    const items = await getVendorMenu(req.params.vendorId);
    res.status(200).json(items);
  }
});

export default router;
