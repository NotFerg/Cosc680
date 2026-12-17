import { MapContainer, TileLayer } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import "./FoodTruckMap.css";
import { MapControls } from "./MapControls.jsx";

const christchurchCenter = [-43.5321, 172.6362];

export function FoodTruckMap({ children }) {
  return (
    <section aria-label='Food truck map'>
      <MapContainer
        className='food-truck-map'
        center={christchurchCenter}
        zoom={13}
        keyboard
        zoomControl={false}
        scrollWheelZoom
      >
        <TileLayer
          url='https://tile.openstreetmap.org/{z}/{x}/{y}.png'
          attribution={
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          }
          maxZoom={19}
        />
        <MapControls />
        {children}
      </MapContainer>
    </section>
  );
}
