
const ALLOWED_FIELDS = new Set([
  "name",
  "cuisine",
  "description",
  "businessHours",
  "imagePath",
  "location",
]);

const ALLOWED_LOCATION_FIELDS = new Set(["latitude", "longitude", "label"]);

const ALLOWED_HOURS_FIELDS = new Set([
  "dayOfWeek",
  "openingTime",
  "closingTime",
  "isClosed",
]);

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

function isObject(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
}

function invalid(message) {
  return {
    changes: null,
    message,
  };
}

export function validateVendorProfileChanges(body, vendorId) {
  // 1. Validate the request body.

  if (!isObject(body)) {
    return invalid("Provide a valid vendor profile object.");
  }

  // 2. Reject unexpected fields.

  for (const field of Object.keys(body)) {
    if (!ALLOWED_FIELDS.has(field)) {
      return invalid(`Unexpected field: ${field}`);
    }
  }

  // 3. Validate basic profile fields.

  if (
    typeof body.name !== "string" ||
    !body.name.trim() ||
    body.name.trim().length > 100
  ) {
    return invalid("Name must contain 1 to 100 characters.");
  }

  if (
    typeof body.cuisine !== "string" ||
    !body.cuisine.trim() ||
    body.cuisine.trim().length > 50
  ) {
    return invalid("Category must contain 1 to 50 characters.");
  }

  if (
    typeof body.description !== "string" ||
    body.description.length > 1000
  ) {
    return invalid("Description must not exceed 1000 characters.");
  }

  // 4. Validate weekly business hours.

  if (
    !Array.isArray(body.businessHours) ||
    body.businessHours.length > 7
  ) {
    return invalid("Provide valid weekly business hours.");
  }

  const businessHours = [];
  const usedDays = new Set();

  for (const hours of body.businessHours) {
    if (!isObject(hours)) {
      return invalid("Invalid business hours record.");
    }

    for (const field of Object.keys(hours)) {
      if (!ALLOWED_HOURS_FIELDS.has(field)) {
        return invalid(`Unexpected business hours field: ${field}`);
      }
    }

    if (
      !Number.isInteger(hours.dayOfWeek) ||
      hours.dayOfWeek < 1 ||
      hours.dayOfWeek > 7
    ) {
      return invalid("Invalid day of week.");
    }

    if (usedDays.has(hours.dayOfWeek)) {
      return invalid("Duplicate business hours day.");
    }

    usedDays.add(hours.dayOfWeek);

    if (typeof hours.isClosed !== "boolean") {
      return invalid("Invalid business hours status.");
    }

    if (hours.isClosed) {
      if (
        hours.openingTime !== null ||
        hours.closingTime !== null
      ) {
        return invalid("Closed days must not contain opening times.");
      }
    } else {
      if (
        typeof hours.openingTime !== "string" ||
        typeof hours.closingTime !== "string" ||
        !TIME_PATTERN.test(hours.openingTime) ||
        !TIME_PATTERN.test(hours.closingTime)
      ) {
        return invalid("Invalid opening or closing time.");
      }

      if (hours.openingTime >= hours.closingTime) {
        return invalid("Closing time must be later than opening time.");
      }
    }

    businessHours.push({
      dayOfWeek: hours.dayOfWeek,
      openingTime: hours.openingTime,
      closingTime: hours.closingTime,
      isClosed: hours.isClosed,
    });
  }

  // 5. Construct explicitly allowed changes.

  const changes = {
    name: body.name.trim(),
    cuisine: body.cuisine.trim(),
    description: body.description,
    businessHours,
  };

  // 6. Validate optional image path.

  if (Object.hasOwn(body, "imagePath")) {
    const imagePattern = new RegExp(
      `^${vendorId}/[A-Za-z0-9_-]+\\.(jpg|jpeg|png|webp)$`,
    );

    if (
      typeof body.imagePath !== "string" ||
      body.imagePath.length > 255 ||
      !imagePattern.test(body.imagePath)
    ) {
      return invalid("Invalid vendor image path.");
    }

    changes.imagePath = body.imagePath;
  }

  if (Object.hasOwn(body, "location")) {
    const location = body.location;
    if (!isObject(location) || Object.keys(location).some((field) => !ALLOWED_LOCATION_FIELDS.has(field))) {
      return invalid("Provide a valid location object.");
    }

    const { latitude, longitude } = location;
    if (!Number.isFinite(latitude) || Math.abs(latitude) > 90) {
      return invalid("Latitude must be a number between -90 and 90.");
    }
    if (!Number.isFinite(longitude) || Math.abs(longitude) > 180) {
      return invalid("Longitude must be a number between -180 and 180.");
    }

    changes.location = { latitude, longitude };
    if (Object.hasOwn(location, "label")) {
      if (typeof location.label !== "string" || location.label.includes("\u0000")) {
        return invalid("Location label must be valid text.");
      }
      changes.location.label = location.label.trim();
    }
  }

  return {
    changes,
    message: null,
  };
}
