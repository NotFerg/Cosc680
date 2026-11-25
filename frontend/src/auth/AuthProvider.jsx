
import {
  createContext,
  useContext,
  useEffect,
  useState,
} from 'react'

import { startSessionManagement } from '../lib/session.js'

const AuthContext = createContext(null)

const INITIAL_AUTH_STATE = {
  status: 'loading',
  session: null,
  user: null,
}

export function AuthProvider({ client, children }) {
  const [authState, setAuthState] = useState(INITIAL_AUTH_STATE)

  useEffect(() => {
    setAuthState(INITIAL_AUTH_STATE)

    return startSessionManagement(client, setAuthState)
  }, [client])

  return (
    <AuthContext.Provider value={authState}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)

  if (context === null) {
    throw new Error('useAuth must be used within an AuthProvider')
  }

  return context
}