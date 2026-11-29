import React from "react";
import { createRoot } from "react-dom/client";

import App from "./App.jsx";
import VendorMenu from "./components/vendorMenu.jsx";
import { BrowserRouter, Routes, Route } from "react-router";
import { AuthProvider } from "./auth/AuthProvider.jsx";
import { supabase } from "./lib/supabase.js";
import "bootstrap/dist/css/bootstrap.min.css";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider client={supabase}>
        <Routes>
          <Route path='/' element={<App />} />
          <Route path='/vendors/:vendorId/menu' element={<VendorMenu />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
