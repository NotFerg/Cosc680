const priceFormat = /^[0-9]{1,8}(\.[0-9]{1,2})?$/;
const detailFields = ["name", "price_nzd", "description"];

function isMenuText(value) {
  return typeof value === "string" && value.isWellFormed() && !value.includes("\0");
}

export function validateMenuChanges(body, creating) {
  const fields = creating ? detailFields : [...detailFields, "is_available"];
  if (!body || typeof body !== "object" || Array.isArray(body) ||
      Object.keys(body).length === 0 || Object.keys(body).some(key => !fields.includes(key))) {
    return { message: "Provide only supported menu item fields" };
  }

  const changes = { ...body };
  if (creating || Object.hasOwn(body, "name")) {
    if (!isMenuText(body.name) || !body.name.trim()) {
      return { message: "Enter an item name" };
    }
    changes.name = body.name.trim();
  }
  if (creating || Object.hasOwn(body, "price_nzd")) {
    if (typeof body.price_nzd !== "string" || !priceFormat.test(body.price_nzd) ||
        Number(body.price_nzd) > 21474836.47) {
      return { message: "Enter a non-negative NZD price up to 21,474,836.47 with at most two decimal places" };
    }
  }
  if (Object.hasOwn(body, "description")) {
    if (body.description !== null && !isMenuText(body.description)) {
      return { message: "Enter a valid description" };
    }
    changes.description = body.description?.trim() || null;
  }
  if (Object.hasOwn(body, "is_available") && typeof body.is_available !== "boolean") {
    return { message: "Availability must be true or false" };
  }
  return { changes };
}
