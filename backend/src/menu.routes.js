import { getVendorMenu } from "./services/menu.service.js";
import { Router } from "express";
const router = Router();

// Fetches route to get menu of single vendor
router.get("/:vendorId/menu", async (req, res) => {
  const items = await getVendorMenu(req.params.vendorId);
  res.json(items);
});

export default router;
