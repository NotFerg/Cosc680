import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router";

import { ProtectedRoute } from "./auth/ProtectedRoute.jsx";
import VendorMenuPage from "./pages/VendorMenuPage.jsx";
import { HomePage } from "./pages/HomePage.jsx";
import { LoginPage } from "./pages/LoginPage.jsx";
import { AccountPage } from "./pages/AccountPage.jsx";
import { OrderStatusPage } from "./pages/OrderStatusPage.jsx";

import VendorOrdersPage from "./features/staff-orders/VendorOrdersPage.jsx";

const StaffOrdersPreview = import.meta.env.DEV
  ? lazy(() => import("./features/staff-orders/StaffOrdersPreview.jsx"))
  : null;

const MapPage = lazy(() => import("./pages/MapPage.jsx"));
import VendorsPage from "./pages/VendorsPage.jsx";
import VendorOrdersPage from "./features/staff-orders/VendorOrdersPage.jsx";
import Navbar from "./components/Navbar.jsx";
import { OrderStatusPage } from "./pages/OrderStatusPage.jsx";
import CartPage from "./pages/CartPage.jsx";
import { CartProvider } from "./cart/CartProvider.jsx";
import { OrderConfirmationPage } from "./pages/OrderConfirmationPage.jsx";

const StaffOrdersPreview = import.meta.env.DEV
  ? lazy(() => import("./features/staff-orders/StaffOrdersPreview.jsx"))
  : null;

export default function App() {
  return (
    <CartProvider>
      <Navbar />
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
        <Route path='/signup' element={<LoginPage key='signup' signingUp />} />
        <Route path='/vendors' element={<VendorsPage />} />
        <Route path='/vendors/:vendorId/menu' element={<VendorMenuPage />} />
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
        <Route element={<ProtectedRoute />}>
          <Route
            path='/vendors/:vendorId/orders'
            element={<VendorOrdersPage />}
          />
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
