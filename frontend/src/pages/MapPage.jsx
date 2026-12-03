import { useEffect, useState } from "react";
import { FoodTruckMap } from "../components/FoodTruckMap.jsx";
import { FoodTruckMarkers } from "../components/FoodTruckMarkers.jsx";
import { foodTruckStatusLegend } from "../components/foodTruckStatuses.js";
import { fetchVendorMap } from "../services/vendorMapService.js";

export default function MapPage() {
  const [request, setRequest] = useState({ status: "loading", vendors: [] });

  useEffect(() => {
    const controller = new AbortController();

    async function loadVendors() {
      try {
        const vendors = await fetchVendorMap({ signal: controller.signal });
        if (!controller.signal.aborted) {
          setRequest({ status: "success", vendors });
        }
      } catch {
        if (!controller.signal.aborted) {
          setRequest({ status: "error", vendors: [] });
        }
      }
    }

    loadVendors();
    return () => controller.abort();
  }, []);

  return (
    <main className="container py-3">
      <h1>Map</h1>
      {request.status === "loading" && <p role="status">Loading food trucks…</p>}
      {request.status === "error" && <p role="status">Could not load food truck locations.</p>}
      <FoodTruckMap>
        <FoodTruckMarkers vendors={request.vendors} />
      </FoodTruckMap>
      {request.vendors.length > 0 && (
        <ul aria-label="Food truck status legend" role="list" className="list-unstyled d-flex flex-wrap gap-2 mt-2 mb-0 small">
          {foodTruckStatusLegend.map(({ label, variant, symbol }) => (
            <li key={variant} className={`food-truck-status-${variant} d-flex align-items-center gap-1`}>
              <span className="food-truck-status-symbol" aria-hidden="true">{symbol}</span>
              {label}
            </li>
          ))}
        </ul>
      )}
      <p className="small mt-2">
        <a href={`${import.meta.env.BASE_URL}map-dependency-licenses.txt`}>
          Map software licenses
        </a>
      </p>
    </main>
  );
}
