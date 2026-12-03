import { divIcon } from "leaflet";
import { Marker, Popup } from "react-leaflet";
import { Link } from "react-router";
import { getFoodTruckStatus } from "./foodTruckStatuses.js";

function createFoodTruckIcon(name, { label, variant, symbol }) {
  const content = document.createElement("span");
  const statusSymbol = document.createElement("span");
  statusSymbol.className = "food-truck-status-symbol";
  statusSymbol.setAttribute("aria-hidden", "true");
  statusSymbol.textContent = symbol;

  const accessibleName = document.createElement("span");
  accessibleName.className = "visually-hidden";
  accessibleName.textContent = `${name}, ${label}`;
  content.append(statusSymbol, accessibleName);

  return divIcon({
    className: `food-truck-marker food-truck-status-${variant}`,
    html: content,
    iconSize: [25, 41],
    iconAnchor: [12, 41],
    popupAnchor: [1, -34],
  });
}

export function FoodTruckMarkers({ vendors }) {
  return vendors.map(({ id, name, location, status }) => {
    const operatingStatus = getFoodTruckStatus(status);
    return (
      <Marker
        key={id}
        position={[location.latitude, location.longitude]}
        icon={createFoodTruckIcon(name, operatingStatus)}
        title={name}
      >
        <Popup>
          <strong className="d-block">{name}</strong>
          <span className="d-block">{operatingStatus.label}</span>
          <Link to={`/vendors/${id}/menu`}>View Menu</Link>
        </Popup>
      </Marker>
    );
  });
}
