
const VALID_STATUSES = new Set([
  "open",
  "closed",
  "sold_out",
]);

export function validateVendorStatusChange(body) {
  if (
    body === null ||
    typeof body !== "object" ||
    Array.isArray(body)
  ) {
    return {
      changes: null,
      message: "Provide a valid status object.",
    };
  }

  const fields = Object.keys(body);

  if (
    fields.length !== 1 ||
    !Object.hasOwn(body, "status")
  ) {
    return {
      changes: null,
      message: "Only the status field is allowed.",
    };
  }

  if (!VALID_STATUSES.has(body.status)) {
    return {
      changes: null,
      message: "Status must be open, closed or sold_out.",
    };
  }

  return {
    changes: {
      status: body.status,
    },
    message: null,
  };
}
