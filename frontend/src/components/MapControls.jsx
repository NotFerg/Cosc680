import { useEffect, useRef, useState } from "react";
import { DomEvent } from "leaflet";
import { CircleMarker, useMap } from "react-leaflet";

const iconProps = {
  width: 18,
  height: 18,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
};

function LocateIcon() {
  return (
    <svg {...iconProps}>
      <path d="M21 3 3 10.5l7.5 3L13.5 21 21 3Z" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg {...iconProps}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function MinusIcon() {
  return (
    <svg {...iconProps}>
      <path d="M5 12h14" />
    </svg>
  );
}

export function MapControls() {
  const map = useMap();
  const controlsRef = useRef(null);
  const [zoom, setZoom] = useState(() => map.getZoom());
  const [position, setPosition] = useState(null);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    const el = controlsRef.current;
    if (!el) return;
    DomEvent.disableClickPropagation(el);
    DomEvent.disableScrollPropagation(el);
  }, []);

  useEffect(() => {
    const onZoom = () => setZoom(map.getZoom());
    const onFound = (event) => {
      setLocating(false);
      setError(null);
      setPosition(event.latlng);
    };
    const onError = () => {
      setLocating(false);
      setError("Couldn't find your location.");
    };
    map.on("zoomend", onZoom);
    map.on("locationfound", onFound);
    map.on("locationerror", onError);
    return () => {
      map.off("zoomend", onZoom);
      map.off("locationfound", onFound);
      map.off("locationerror", onError);
      map.stopLocate();
    };
  }, [map]);

  function locate() {
    setLocating(true);
    setError(null);
    map.locate({ setView: true, maxZoom: 16 });
  }

  return (
    <>
      <div className="leaflet-top leaflet-right">
        <div ref={controlsRef} className="leaflet-control food-truck-map-controls">
          <div className="food-truck-map-control-group">
            <button
              type="button"
              className="food-truck-map-control"
              onClick={locate}
              disabled={locating}
              aria-label="Show my location"
              title="Show my location"
            >
              <LocateIcon />
            </button>
            <button
              type="button"
              className="food-truck-map-control"
              onClick={() => map.zoomIn()}
              disabled={zoom >= map.getMaxZoom()}
              aria-label="Zoom in"
              title="Zoom in"
            >
              <PlusIcon />
            </button>
            <button
              type="button"
              className="food-truck-map-control"
              onClick={() => map.zoomOut()}
              disabled={zoom <= map.getMinZoom()}
              aria-label="Zoom out"
              title="Zoom out"
            >
              <MinusIcon />
            </button>
          </div>
          {error && (
            <p role="alert" className="food-truck-map-control-error">
              {error}
            </p>
          )}
        </div>
      </div>
      {position && (
        <CircleMarker
          center={position}
          radius={8}
          pathOptions={{ color: "#fff", weight: 2, fillColor: "#f84e37", fillOpacity: 1 }}
        />
      )}
    </>
  );
}
