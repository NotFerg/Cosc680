import { useMemo } from "react";
import { useParams, useSearchParams } from "react-router";
import { useAuth } from "../../auth/AuthProvider.jsx";
import { localDay } from "./dashboardTotals.js";
import StaffOrderWorkspace from "./StaffOrderWorkspace.jsx";
import VendorDashboard from "./VendorDashboard.jsx";

async function requestOrders(url, token, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, ...options.headers },
    cache: "no-store",
  });
  if (!response.ok) {
    const error = new Error("Order request failed");
    error.status = response.status;
    throw error;
  }
  return response.json();
}

export default function VendorOrdersPage() {
  const { vendorId, orderId } = useParams();
  const [search] = useSearchParams();
  const today = localDay(new Date());
  const date = search.get("date");
  const history =
    date && date < today
      ? "&history=1&date=" + encodeURIComponent(date)
      : search.get("list") === "completed"
        ? "&history=1"
        : "";
  const { user, session } = useAuth();
  const token = session.access_token;
  const base = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");
  const url = `${base}/api/vendors/${encodeURIComponent(vendorId)}/orders`;
  const source = useMemo(
    () => ({
      list(signal) {
        return requestOrders(url + "?list=dashboard" + history, token, {
          signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
        });
      },
      updateStatus(id, status) {
        return requestOrders(`${url}/${encodeURIComponent(id)}/status`, token, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        });
      },
    }),
    [url, token, history],
  );

  return (
    <StaffOrderWorkspace
      key={`${user.id}:${vendorId}`}
      source={source}
      view={VendorDashboard}
      autoRefresh={!orderId && !history}
    />
  );
}
