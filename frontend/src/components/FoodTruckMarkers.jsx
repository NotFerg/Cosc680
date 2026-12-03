import { icon } from "leaflet";
import { Marker, Popup } from "react-leaflet";
import { Link } from "react-router";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";

const foodTruckIcon = icon({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

export function FoodTruckMarkers({ vendors }) {
  return vendors.map(({ id, name, location }) => (
    <Marker
      key={id}
      position={[location.latitude, location.longitude]}
      icon={foodTruckIcon}
      alt={name}
      title={name}
    >
      <Popup>
        <strong className="d-block">{name}</strong>
        <Link to={`/vendors/${id}/menu`}>View Menu</Link>
      </Popup>
    </Marker>
  ));
}
