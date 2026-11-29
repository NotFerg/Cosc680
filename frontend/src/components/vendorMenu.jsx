import MenuItemRow from "./menuItemRow";
import { fetchVendorMenu } from "../services/menuService";
import { useEffect, useState } from "react";
import { useParams } from "react-router";

export default function VendorMenu() {
  const { vendorId } = useParams();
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
          setMessage(menu.length === 0 ? "No menu items yet." : "");
        }
      } catch {
        if (!ignore) {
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
      {/*list-group-flush*/}
      <ul className='list-group '>
        {items.map((item) => (
          <MenuItemRow key={item.item_no} item={item} />
        ))}
      </ul>
    </section>
  );
}
