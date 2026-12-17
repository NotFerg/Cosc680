import { Link } from "react-router";
import { useEffect, useState } from "react";
import { latLng } from "leaflet";
import VendorSection from "../components/VendorSection.jsx";
import { FoodTruckExplorer } from "../components/FoodTruckExplorer.jsx";
import { fetchVendors } from "../services/menuService.js";

export function HomePage() {
  const [userLocation, setUserLocation] = useState(null);
  const [images, setImages] = useState(() => new Map());
  useEffect(() => {
    let ignore = false;

    async function loadImages() {
      try {
        const vendors = await fetchVendors();

        if (!ignore) {
          setImages(
            new Map(vendors.map((vendor) => [vendor.id, vendor.imageUrl])),
          );
        }
      } catch (error) {
        console.error("Failed to load vendor images", error);
      }
    }

    loadImages();

    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    if (!navigator.geolocation) {
      console.log("Geolocation is not supported");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setUserLocation({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
      },
      (error) => {
        console.error("Could not retrieve location", error.message);
      },
      { timeout: 10000 },
    );
  }, []);

  function renderBeforeMap({
    vendors,
    visibleVendors,
    exactMatch,
    searchTerm,
  }) {
    const isSearching = searchTerm.length > 0;

    function addImage(vendor) {
      return {
        ...vendor,
        imageUrl: images.get(vendor.id),
      };
    }

    const recommendedVendors = vendors
      .filter((vendor) => vendor.status === "open")
      .slice(0, 2)
      .map(addImage);

    const searchResults = visibleVendors
      .slice()
      .sort((a, b) => {
        if (a.id === exactMatch?.id) return -1;
        if (b.id === exactMatch?.id) return 1;
        return 0;
      })
      .slice(0, 2)
      .map(addImage);

    const referenceLocation = exactMatch ? exactMatch.location : userLocation;
    const nearbyVendors =
      referenceLocation && (!isSearching || exactMatch)
        ? vendors
            .filter((vendor) => vendor.location != null)
            .map((vendor) => ({
              ...vendor,
              distance: latLng(
                referenceLocation.latitude,
                referenceLocation.longitude,
              ).distanceTo([
                vendor.location.latitude,
                vendor.location.longitude,
              ]),
            }))
            .sort((a, b) => {
              if (a.id === exactMatch?.id) return -1;
              if (b.id === exactMatch?.id) return 1;
              return a.distance - b.distance;
            })
            .slice(0, 2)
            .map(addImage)
        : [];

    return (
      <>
        {isSearching ? (
          <VendorSection title='Search Results' vendors={searchResults} />
        ) : (
          <VendorSection title='For You' vendors={recommendedVendors} />
        )}

        <VendorSection
          title={exactMatch ? `Near ${exactMatch.name}` : "Nearby"}
          vendors={nearbyVendors}
        />

        {!userLocation && !isSearching && vendors.length > 0 && (
          <p className='small'>Enable location to see nearby vendors.</p>
        )}

        <div className='d-flex justify-content-between align-items-center mb-2'>
          <h2 className='bagel-fat-one-regular mb-0'>Map</h2>

          <Link className='auth__link' to='/map'>
            View map
          </Link>
        </div>
      </>
    );
  }

  return (
    <main className='container home-page'>
      <div className='d-flex justify-content-between align-items-center mb-4'>
        <h1 className='bagel-fat-one-regular mb-0'>Home</h1>

        <Link className='auth__link' to='/vendors'>
          Browse vendors
        </Link>
      </div>

      {/* renderBeforeMap given by FoodTrucKExplorer, */}
      <FoodTruckExplorer renderBeforeMap={renderBeforeMap} preferExactPin />
    </main>
  );
}
