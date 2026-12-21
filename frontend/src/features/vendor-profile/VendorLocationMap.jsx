import { useEffect } from "react";
import { MapContainer, TileLayer, CircleMarker, Popup, useMapEvents } from "react-leaflet";
import "leaflet/dist/leaflet.css";

const christchurchCenter = [-43.5321, 172.6362];

function LocationPicker({ latitude, longitude, onSelect }) {
  const map = useMapEvents({
    click({ latlng }) {
      onSelect(latlng.wrap());
    },
  });

  useEffect(() => {
    if (latitude === undefined || longitude === undefined) return;
    const position = [latitude, longitude];
    if (!map.getBounds().contains(position)) {
      map.panTo(position, { animate: false });
    }
  }, [map, latitude, longitude]);

  return null;
}

export default function VendorLocationMap({ location, onSelect }) {
  const latitude = location?.latitude;
  const longitude = location?.longitude;

  const hasValidLocation =
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180;

  if (!hasValidLocation && !onSelect) {
    return (
      <div className="vendor-profile__map-placeholder">
        No location set.
      </div>
    );
  }

  const position = hasValidLocation ? [latitude, longitude] : null;

  return (
    <div role="region" aria-label={onSelect ? "Location picker map" : "Saved location map"}>
      <MapContainer
        key={onSelect ? "editor" : `${latitude}:${longitude}`}
        className="vendor-profile__map"
        center={position ?? christchurchCenter}
        zoom={position ? 15 : 13}
        scrollWheelZoom={false}
        zoomControl
      >
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          maxZoom={19}
        />
        {onSelect && (
          <LocationPicker
            latitude={position?.[0]}
            longitude={position?.[1]}
            onSelect={onSelect}
          />
        )}
        {position && (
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
            {!onSelect && <Popup>{location.label || "Food truck location"}</Popup>}
          </CircleMarker>
        )}
      </MapContainer>
    </div>
  );
}
