import { useCart } from "../cart/CartProvider.jsx";
import MenuItemRow from "../components/menuItemRow";
import { fetchVendorMenu } from "../services/menuService";
import { useEffect, useState } from "react";
import { useParams } from "react-router";
import ErrorPage from "./ErrorPage";
import FailMenuPage from "./FailMenuPage";

export default function VendorMenuPage() {
  const { vendorId } = useParams();
  const {
    cart,
    addCartItem,
    isCartLocked,
    isSubmitting,
  } = useCart();

  const isSameVendor =
    cart.vendorId === null ||
    cart.vendorId === Number(vendorId);

  const canAdd = isSameVendor && !isCartLocked;
  const [items, setItems] = useState([]);
  const [message, setMessage] = useState("Loading Menu...");
  useEffect(() => {
    let ignore = false;
    async function loadMenu() {
      setItems([]);
      setMessage("Loading Menu...");

      try {
        const menu = await fetchVendorMenu(vendorId);
        if (!ignore) {
          setItems(menu);
          if (menu.length === 0) {
            <FailMenuPage />;
          }
          setMessage(menu.length === 0 ? "No menu items yet." : "");
        }
      } catch {
        if (!ignore) {
          <ErrorPage />;
          setMessage("Could not load this menu. Please try again.");
        }
      }
    }
    loadMenu();
    return () => {
      ignore = true;
    };
  }, [vendorId]);

  return (
    <section>
      <h2>Menu</h2>

      {message && <p role='status'>{message}</p>}

      {!isSameVendor && !isCartLocked && (
        <div className='alert alert-warning' role='alert'>
          Your order contains items from another vendor.
          Remove those items before adding items from this vendor.
        </div>
      )}

      {isCartLocked && (
        <div className='alert alert-warning' role='alert'>
          {isSubmitting
            ? "Your order is being submitted. Please wait."
            : "Your previous order outcome is uncertain. Please check your order before adding more items."}
        </div>
      )}

      <ul className='list-group list-group-flush'>
        {items.map((item) => (
          <MenuItemRow
            key={item.item_no}
            item={item}
            canAdd={canAdd}
            onAdd={(selectedItem) =>
              addCartItem(vendorId, selectedItem)
            }
          />
        ))}
      </ul>
    </section>
  );
}
