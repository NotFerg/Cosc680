import { Navigate, Route, Routes } from "react-router";

import { ProtectedRoute } from "./auth/ProtectedRoute.jsx";
import VendorMenuPage from "./pages/VendorMenuPage.jsx";
import { HomePage } from "./pages/HomePage.jsx";
import { LoginPage } from "./pages/LoginPage.jsx";
import { AccountPage } from "./pages/AccountPage.jsx";
import VendorsPage from "./pages/VendorsPage.jsx";
import Navbar from "./components/Navbar.jsx";

export default function App() {
  return (
    <>
      <Navbar />
      <Routes>
        <Route path='/' element={<HomePage />} />
        <Route path='/login' element={<LoginPage />} />
        <Route path='/vendors' element={<VendorsPage />} />
        <Route path='/vendors/:vendorId/menu' element={<VendorMenuPage />} />
        <Route element={<ProtectedRoute />}>
          <Route path='/account' element={<AccountPage />} />
        </Route>
        <Route path='*' element={<Navigate to='/' replace />} />
      </Routes>
    </>
  );
}
