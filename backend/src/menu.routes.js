import { Router } from "express";
const router = Router();

// Gets the whole menu for a single vendor
router.get("/:vendorId/menu", (req, res) => {
  res.json({ requestedVendor: req.params.vendorId });
});

export default router;
