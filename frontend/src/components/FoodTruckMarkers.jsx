import { icon } from "leaflet";
import { Marker } from "react-leaflet";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";

const foodTruckIcon = icon({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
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
    />
  ));
}
