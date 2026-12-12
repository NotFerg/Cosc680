import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router";

import { ProtectedRoute } from "./auth/ProtectedRoute.jsx";
import VendorMenuPage from "./pages/VendorMenuPage.jsx";
import { HomePage } from "./pages/HomePage.jsx";
import { LoginPage } from "./pages/LoginPage.jsx";
import { AccountPage } from "./pages/AccountPage.jsx";
import { OrderStatusPage } from "./pages/OrderStatusPage.jsx";

import VendorOrdersPage from "./features/staff-orders/VendorOrdersPage.jsx";
import StaffMenuPage from "./features/staff-menu/StaffMenuPage.jsx";
import VendorProfilePage from "./features/vendor-profile/VendorProfilePage.jsx";
import VendorStatusPage from "./features/vendor-status/VendorStatusPage.jsx";

const StaffOrdersPreview = import.meta.env.DEV
  ? lazy(() => import("./features/staff-orders/StaffOrdersPreview.jsx"))
  : null;

const StaffMenuPreview = import.meta.env.DEV
  ? lazy(() => import("./features/staff-menu/StaffMenuPreview.jsx"))
  : null;

const MapPage = lazy(() => import("./pages/MapPage.jsx"));
import VendorsPage from "./pages/VendorsPage.jsx";
import Navbar from "./components/Navbar.jsx";
import CartPage from "./pages/CartPage.jsx";
import { CartProvider } from "./cart/CartProvider.jsx";
import { OrderConfirmationPage } from "./pages/OrderConfirmationPage.jsx";
import { RegisterPage } from "./pages/RegisterPage.jsx";
import ResetPasswordPage from "./pages/ResetPasswordPage.jsx";
import { VendorHomePage } from "./pages/VendorHomePage.jsx";

import VendorLayout from "./layouts/VendorLayout.jsx";
import VendorPagePlaceholder from "./components/VendorPagePlaceholder.jsx";

export default function App() {
  const { pathname } = useLocation();

  const isVendorManagementRoute =
    /^\/vendors\/[^/]+(?:\/(?:dashboard|profile|status|manage-menu|orders)(?:\/.*)?)?\/?$/.test(
      pathname
    );

  const showNavbar =
    !isVendorManagementRoute &&
    ![
      "/",
      "/login",
      "/signup",
      "/reset-password",
      "/vendor-home",
      "/preview/staff-menu",
    ].includes(pathname);
  return (
    <CartProvider>
      {showNavbar && <Navbar />}
      <Routes>
        <Route path='/' element={<HomePage />} />
        <Route
          path='/map'
          element={
            <Suspense fallback={<p role='status'>Loading map…</p>}>
              <MapPage />
            </Suspense>
          }
        />
        <Route path='/login' element={<LoginPage />} />
        <Route path='/signup' element={<RegisterPage />} />
        <Route path='/vendors' element={<VendorsPage />} />
        <Route path='/vendors/:vendorId/menu' element={<VendorMenuPage />} />
        <Route path='/reset-password' element={<ResetPasswordPage />} />
        <Route path='/cart' element={<CartPage />} />
        {StaffOrdersPreview && (
          <Route
            path='/preview/staff-orders'
            element={
              <Suspense fallback={<p role='status'>Loading order queue…</p>}>
                <StaffOrdersPreview />
              </Suspense>
            }
          />
        )}

        {StaffMenuPreview && (
          <Route
            path='/preview/staff-menu'
            element={
              <Suspense fallback={<p role='status'>Loading menu…</p>}>
                <StaffMenuPreview />
              </Suspense>
            }
          />
        )}

        <Route path='/vendor-home' element={<VendorHomePage />} />

        <Route element={<ProtectedRoute />}>
          <Route
            path='/vendors/:vendorId'
            element={<VendorLayout />}
          >
            <Route
              index
              element={<Navigate to='dashboard' replace />}
            />

            <Route
              path='dashboard/:orderId?'
              element={<VendorOrdersPage />}
            />

            <Route
              path='profile'
              element={<VendorProfilePage />}
            />

            <Route
              path='status'
              element={<VendorStatusPage />}
            />

            <Route
              path='manage-menu'
              element={<StaffMenuPage />}
            />

            <Route
              path='orders'
              element={<Navigate to='../dashboard' replace />}
            />
          </Route>
          <Route path='/account' element={<AccountPage />} />
          <Route path='/orders/:orderId' element={<OrderStatusPage />} />
          <Route
            path='/orders/:orderId/confirmation'
            element={<OrderConfirmationPage />}
          />
        </Route>
        <Route path='*' element={<Navigate to='/' replace />} />
      </Routes>
    </CartProvider>
  );
}
