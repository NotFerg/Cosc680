import { getVendorMenu } from "./services/menu.service.js";
import {
  createVendorDetailReader,
  listVendors,
  listVendor,
  listVendorsForMap,
} from "./services/vendor.service.js";
import { Router } from "express";
export function createMenuRouter({
  readVendorDetail = createVendorDetailReader(),
} = {}) {
  const router = Router();

  //Returns list of all vendors
  router.get("/", async (req, res) => {
    res.set("Cache-Control", "no-store");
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

  router.get("/map", async (_req, res) => {
    res.set("Cache-Control", "no-store");
    try {
      const vendors = await listVendorsForMap();
      return res.status(200).json(vendors);
    } catch (error) {
      console.error("Failed to load vendor map data", { code: error?.code });
      return res
        .status(500)
        .json({ message: "Could not load vendor map data" });
    }
  });

  //Returns information of specific vendor
  router.get("/:vendorId", async (req, res) => {
    res.set("Cache-Control", "no-store");
    const { vendorId } = req.params;
    if (!/^\d+$/.test(vendorId) || Number(vendorId) > 2147483647) {
      return res.status(400).json({ message: "Vendor ID must be an integer" });
    } else {
      try {
        const vendor = await readVendorDetail(vendorId);
        if (vendor === null) {
          return res.status(404).json({ message: "Vendor profile is missing" });
        } else {
          res.status(200).json(vendor);
        }
      } catch (e) {
        console.error("Failed to load vendor details", {
          vendorId,
          code: e?.code,
        });
        res
          .status(500)
          .json({ message: "Could not load the vendor information" });
      }
    }
  });

  //Returns menu of a specific vendor
  router.get("/:vendorId/menu", async (req, res) => {
    res.set("Cache-Control", "no-store");
    const { vendorId } = req.params;
    if (!/^\d+$/.test(vendorId) || Number(vendorId) > 2147483647) {
      return res.status(400).json({ message: "Vendor ID must be an integer" });
    } else {
      try {
        const vendor = await listVendor(vendorId);
        if (vendor === null) {
          return res.status(404).json({ message: "Vendor profile is missing" });
        }
        const items = await getVendorMenu(vendorId);
        return res.status(200).json(items);
      } catch (error) {
        console.error("Failed to load vendor menu", { vendorId, error });
        return res
          .status(500)
          .json({ message: "Could not load the vendor menu" });
      }
    }
  });

  return router;
}

export default createMenuRouter();
