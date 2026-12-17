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
import { useAuth } from "../auth/AuthProvider.jsx";

export default function VendorMenuPage() {
  const { vendorId } = useParams();
  return <VendorMenu key={vendorId} vendorId={vendorId} />;
}

function VendorMenu({ vendorId }) {
  const [details, setDetails] = useState(undefined);
  const [unavailable, setUnavailable] = useState(false);
  const {
    cart,
    addCartItem,
    clearCart,
    updateCartQuantity,
    removeCartItem,
    isCartLocked,
    isSubmitting,
  } = useCart();

  const isSameVendor =
    cart.vendorId === null || cart.vendorId === Number(vendorId);

  const canAdd = !isCartLocked;
  const [items, setItems] = useState([]);
  const [menuMessage, setMenuMessage] = useState("Loading Menu...");
  const { status } = useAuth();

  function getItemQuantity(itemNo) {
    if (!isSameVendor) return 0;

    const cartItem = cart.items.find((item) => item.itemNo === itemNo);

    return cartItem?.quantity ?? 0;
  }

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

  function formatTime(value) {
    const [hour, minute] = value.split(":");
    const h = Number(hour);

    return `${h % 12 || 12}:${minute} ${h < 12 ? "am" : "pm"}`;
  }

  function handleAdd(item) {
    if (!isSameVendor) {
      const confirmed = window.confirm(
        "Clear your cart and switch to this truck?",
      );

      if (!confirmed) return;

      clearCart();
    }
    addCartItem(vendorId, item);
  }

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
            <p className='mb-2 albert-sans-400'>~{waitLabel} Wait Time</p>
          </>
        )}
        {details !== undefined && (
          <p className='mb-2 albert-sans-400'>
            {!details?.operatingHours
              ? "Operating hours unavailable"
              : details.operatingHours.is_closed
                ? "Closed today"
                : `${formatTime(details.operatingHours.opening_time)} – ${formatTime(details.operatingHours.closing_time)}`}
          </p>
        )}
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
            quantity={getItemQuantity(item.item_no)}
            onAdd={status === "authenticated" ? handleAdd : undefined}
            onDecrease={(quantity) => {
              if (quantity === 1) {
                removeCartItem(item.item_no);
              } else {
                updateCartQuantity(item.item_no, quantity - 1);
              }
            }}
          />
        ))}
      </ul>
    </div>
  );
}
