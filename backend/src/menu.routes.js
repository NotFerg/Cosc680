import { getVendorMenu } from "./services/menu.service.js";
import { listVendors, listVendor } from "./services/vendor.service.js";
import { Router } from "express";
const router = Router();

//Returns list of all vendors
router.get("/", async (req, res) => {
  try {
    const response = await listVendors();
    res.status(200).json(response);
  } catch (e) {
    console.error("Failed to load vendors", {
      error: e,
    });
    res.status(500).json({ message: "Could not load the vendors" });
  }
});

//Returns information of specific vendor
router.get("/:vendorId", async (req, res) => {
  if (
    !/^\d+$/.test(req.params.vendorId) ||
    Number(req.params.vendorId) > 2147483647
  ) {
    return res.status(400).json({ message: "Vendor ID must be an integer" });
  } else {
    try {
      const vendor = await listVendor(req.params.vendorId);
      if (vendor === null) {
        return res.status(404).json({ message: "Vendor profile is missing" });
      } else {
        res.status(200).json(vendor);
      }
    } catch (e) {
      console.error("Failed to load vendor menu", {
        vendorId: req.params.vendorId,
        error: e,
      });
      res
        .status(500)
        .json({ message: "Could not load the vendor information" });
    }
  }
});

//Returns menu of a specific vendor
router.get("/:vendorId/menu", async (req, res) => {
  if (
    !/^\d+$/.test(req.params.vendorId) ||
    Number(req.params.vendorId) > 2147483647
  ) {
    return res.status(400).json({ message: "Vendor ID must be an integer" });
  } else {
    try {
      const vendor = await listVendor(req.params.vendorId);
      if (vendor === null) {
        return res.status(404).json({ message: "Vendor profile is missing" });
      }
      const items = await getVendorMenu(req.params.vendorId);
      return res.status(200).json(items);
    } catch (error) {
      console.error("Failed to load vendor menu", { vendorId, error });
      return res
        .status(500)
        .json({ message: "Could not load the vendor menu" });
    }
  }
});

export default router;
