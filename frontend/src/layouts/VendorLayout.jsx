import { Outlet } from "react-router";
import VendorSidebar from "../components/VendorSidebar.jsx";
import "./VendorLayout.css";

export default function VendorLayout() {
  return (
    <div className="vendor-layout">
      <VendorSidebar />

      <main className="vendor-layout__content">
        <Outlet />
      </main>
    </div>
  );
}
