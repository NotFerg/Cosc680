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

export default function App() {
  return (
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
      <Route path='/vendors/:vendorId/menu' element={<VendorMenuPage />} />

      {StaffOrdersPreview && (
        <Route path='/preview/staff-orders' element={
          <Suspense fallback={<p role='status'>Loading order queue…</p>}>
            <StaffOrdersPreview />
          </Suspense>
        } />
      )}
      <Route element={<ProtectedRoute />}>
        <Route path='/vendors/:vendorId/orders' element={<VendorOrdersPage />} />
        <Route path='/account' element={<AccountPage />} />
        <Route path='/orders/:orderId' element={<OrderStatusPage />} />
      </Route>

      <Route path='*' element={<Navigate to='/' replace />} />
    </Routes>
  );
}
