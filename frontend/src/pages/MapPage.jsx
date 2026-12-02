import { useEffect, useState } from "react";
import { FoodTruckMap } from "../components/FoodTruckMap.jsx";
import { FoodTruckMarkers } from "../components/FoodTruckMarkers.jsx";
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
      <p className="small mt-2">
        <a href={`${import.meta.env.BASE_URL}map-dependency-licenses.txt`}>
          Map software licenses
        </a>
      </p>
    </main>
  );
}
