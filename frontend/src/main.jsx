import React from 'react';
import { createRoot } from 'react-dom/client';
import 'bootstrap/dist/css/bootstrap.min.css';
import { BrowserRouter } from 'react-router';

import App from './App.jsx';
import { AuthProvider } from './auth/AuthProvider.jsx';
import { supabase } from './lib/supabase.js';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider client={supabase}>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
