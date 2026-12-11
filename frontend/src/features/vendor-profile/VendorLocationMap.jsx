
import { MapContainer, TileLayer, CircleMarker, Popup } from "react-leaflet";
import "leaflet/dist/leaflet.css";

export default function VendorLocationMap({ location }) {
  const latitude = location?.latitude;
  const longitude = location?.longitude;

  const hasValidLocation =
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180;

  if (!hasValidLocation) {
    return (
      <div className="vendor-profile__map-placeholder">
        No location set.
      </div>
    );
  }

  const position = [latitude, longitude];

  return (
    <MapContainer
      key={`${latitude}:${longitude}`}
      className="vendor-profile__map"
      center={position}
      zoom={15}
      scrollWheelZoom={false}
      zoomControl={true}
    >
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        maxZoom={19}
      />

      <CircleMarker
        center={position}
        radius={9}
        pathOptions={{
          color: "#ffffff",
          weight: 2,
          fillColor: "#f84e37",
          fillOpacity: 1,
        }}
      >
        <Popup>
          {location.label || "Food truck location"}
        </Popup>
      </CircleMarker>
    </MapContainer>
  );
}
