import { json, Router } from "express";
import { requireVendorOperator } from "./middleware/requireVendorOperator.js";
import { createStaffMenuItem, listStaffMenu, updateStaffMenuItem } from "./services/staff-menu.service.js";
import { validateMenuChanges } from "./validators/menuValidation.js";

const router = Router();
const parseJson = json({ limit: "4kb" });
const saveErrors = new Map([
  ["PT400", [400, "Check the menu item fields"]],
  ["PT403", [403, "Staff access to this vendor is required"]],
  ["PT404", [404, "Menu item not found"]],
  ["PT409", [409, "Could not reserve an item number. Reload the menu before trying again."]],
]);

function invalidJson(error, _req, res, next) {
  if (error.status >= 400 && error.status < 500) {
    return res.status(error.status).json({ message: "Provide a valid JSON menu item" });
  }
  return next(error);
}

router.get("/:vendorId/staff-menu", requireVendorOperator, async (req, res) => {
  const { client, vendorId } = req.vendorAccess;
  try {
    return res.json(await listStaffMenu(client, vendorId));
  } catch {
    // Report read failures without leaking database details.
  }
  return res.status(503).json({ message: "Could not load the menu" });
});

function saveItem(creating) {
  return async function (req, res) {
    const { client, vendorId } = req.vendorAccess;
    const { itemNo: itemParam } = req.params;
    const itemNo = Number(itemParam);
    if (!creating && (!/^\d+$/.test(itemParam) || itemNo < 1 || itemNo > 2147483647)) {
      return res.status(400).json({ message: "Invalid item number" });
    }

    const { changes, message } = validateMenuChanges(req.body, creating);
    if (!changes) return res.status(400).json({ message });

    try {
      const { data, error } = await (creating
        ? createStaffMenuItem(client, vendorId, changes)
        : updateStaffMenuItem(client, vendorId, itemNo, changes));
      const failure = saveErrors.get(error?.code);
      if (failure) {
        const [status, failureMessage] = failure;
        return res.status(status).json({ message: failureMessage });
      }
      if (!error && Number.isInteger(data?.item_no) && data.item_no > 0 &&
          (creating || data.item_no === itemNo)) {
        return res.status(creating ? 201 : 200).json(data);
      }
    } catch {
      // A lost response can leave the save outcome unknown.
    }
    return res.status(503).json({ message: "Could not confirm the menu item save" });
  };
}

router.post("/:vendorId/staff-menu", requireVendorOperator, parseJson, invalidJson, saveItem(true));
router.patch("/:vendorId/staff-menu/:itemNo", requireVendorOperator, parseJson, invalidJson, saveItem(false));

export default router;
