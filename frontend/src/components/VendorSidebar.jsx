import { NavLink } from "react-router";
import logo from "../assets/icon.png";

const navigationItems = [
  {
    label: "Dashboard",
    path: "dashboard",
  },
  {
    label: "Profile",
    path: "profile",
  },
  {
    label: "Status",
    path: "status",
  },
  {
    label: "Menu",
    path: "manage-menu",
  },
  {
    label: "Orders",
    path: "orders",
  },
];

export default function VendorSidebar() {
  return (
    <aside className="vendor-sidebar">
      <div className="vendor-sidebar__brand">
        <img
          src={logo}
          alt="ChowChurch"
          className="vendor-sidebar__logo"
        />
      </div>

      <nav
        className="vendor-sidebar__navigation"
        aria-label="Vendor navigation"
      >
        {navigationItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            className={({ isActive }) =>
              `vendor-sidebar__link${
                isActive ? " is-active" : ""
              }`
            }
          >
            {item.label}
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}
