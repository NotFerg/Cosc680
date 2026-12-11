import { useCart } from "../cart/CartProvider.jsx";
import MenuItemRow from "../components/menuItemRow";
import { getFoodTruckStatus } from "../components/foodTruckStatuses.js";
import {
  fetchVendorDetails,
  fetchVendorMenu,
  VendorUnavailableError,
} from "../services/menuService";
import { useEffect, useState } from "react";
import { useParams } from "react-router";

export default function VendorMenuPage() {
  const { vendorId } = useParams();
  return <VendorMenu key={vendorId} vendorId={vendorId} />;
}

function VendorMenu({ vendorId }) {
  const [details, setDetails] = useState(undefined);
  console.log("DEETS 1", details);
  const [unavailable, setUnavailable] = useState(false);
  const { cart, addCartItem, isCartLocked, isSubmitting } = useCart();

  const isSameVendor =
    cart.vendorId === null || cart.vendorId === Number(vendorId);

  const canAdd = isSameVendor && !isCartLocked;
  const [items, setItems] = useState([]);
  const [menuMessage, setMenuMessage] = useState("Loading Menu...");

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    function handleFailure(error, showMessage) {
      if (signal.aborted) return;
      if (error instanceof VendorUnavailableError) {
        setUnavailable(true);
        controller.abort();
        return;
      }
      showMessage();
    }

    fetchVendorDetails(vendorId, signal)
      .then((vendor) => {
        if (signal.aborted) return;
        setDetails(vendor);
      })
      .catch((error) => handleFailure(error, () => setDetails(null)));

    fetchVendorMenu(vendorId, signal)
      .then((menu) => {
        if (signal.aborted) return;
        setItems(menu);
        setMenuMessage(menu.length === 0 ? "No menu items yet." : "");
      })
      .catch((error) =>
        handleFailure(error, () =>
          setMenuMessage("Could not load this menu. Please try again."),
        ),
      );

    return () => controller.abort();
  }, [vendorId]);

  if (unavailable) {
    return (
      <section>
        <h1>Vendor unavailable</h1>
        <p role='status'>This vendor is not available.</p>
      </section>
    );
  }

  const waitMinutes = details?.estimatedWaitMinutes;
  const waitLabel =
    Number.isSafeInteger(waitMinutes) && waitMinutes >= 0
      ? `${waitMinutes} ${waitMinutes === 1 ? "minute" : "minutes"}`
      : "Estimated wait time unavailable";

  return (
    <div className='container py-3 px-3'>
      <header className='mb-3'>
        <h1 className='text-break bagel-fat-one-regular'>
          {details?.name ?? "Vendor details"}
        </h1>
        {details === undefined ? (
          <p role='status'>Loading vendor details…</p>
        ) : (
          <>
            {details === null && (
              <p role='status'>Could not load vendor details.</p>
            )}
            <p className='mb-2 albert-sans-400'>
              {getFoodTruckStatus(details?.status).label}
            </p>
            <p className='mb-2 albert-sans-400'>~{waitLabel}</p>
          </>
        )}
        <p className='mb-2 albert-sans-400'>Operating Hours</p>
        <p className='mb-2 albert-sans-400'>{details?.location_label}</p>
      </header>
      <h2>Menu</h2>

      {/* {message && <p role='status'>{message}</p>} */}

      {!isSameVendor && !isCartLocked && (
        <div className='alert alert-warning' role='alert'>
          Your order contains items from another vendor. Remove those items
          before adding items from this vendor.
        </div>
      )}

      {isCartLocked && (
        <div className='alert alert-warning' role='alert'>
          {isSubmitting
            ? "Your order is being submitted. Please wait."
            : "Your previous order outcome is uncertain. Please check your order before adding more items."}
        </div>
      )}

      {menuMessage && <p role='status'>{menuMessage}</p>}
      <ul className='list-group list-group-flush'>
        {items.map((item) => (
          <MenuItemRow
            key={item.item_no}
            item={item}
            canAdd={canAdd}
            onAdd={(selectedItem) => addCartItem(vendorId, selectedItem)}
          />
        ))}
      </ul>
    </div>
  );
}
