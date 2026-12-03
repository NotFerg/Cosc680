const unavailableStatus = { label: "Status unavailable", variant: "unavailable", symbol: "?" };

const statuses = new Map([
  ["open", { label: "Open", variant: "open", symbol: "✓" }],
  ["closed", { label: "Closed", variant: "closed", symbol: "×" }],
  ["sold_out", { label: "Sold Out", variant: "sold-out", symbol: "−" }],
]);

export const foodTruckStatusLegend = [...statuses.values(), unavailableStatus];

export function getFoodTruckStatus(status) {
  return statuses.get(status) ?? unavailableStatus;
}
