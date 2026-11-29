import React from "react";
import { createRoot } from "react-dom/client";

import App from "./App.jsx";
import { AuthProvider } from "./auth/AuthProvider.jsx";
import { supabase } from "./lib/supabase.js";
import App from "./App.jsx";
import { AuthProvider } from "./auth/AuthProvider.jsx";
import { supabase } from "./lib/supabase.js";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <AuthProvider client={supabase}>
      <BrowserRouter>
        <Routes>
          <Route path='/' element={<App />} />
          <Route path='/vendors/:vendorId/menu' element={<VendorMenu />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  </React.StrictMode>,
);
