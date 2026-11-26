import React from 'react'
import { createRoot } from 'react-dom/client'

import App from './App.jsx'
import { AuthProvider } from './auth/AuthProvider.jsx'
import { supabase } from './lib/supabase.js'

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AuthProvider client={supabase}>
      <App />
    </AuthProvider>
  </React.StrictMode>,
)
