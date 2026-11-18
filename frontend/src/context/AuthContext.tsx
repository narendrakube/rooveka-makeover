import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import * as api from '../lib/api'
import type { AuthUser } from '../lib/types'

interface AuthContextValue {
  user: AuthUser | null
  isAuthenticated: boolean
  login: (email: string, password: string) => Promise<AuthUser>
  register: (name: string, email: string, password: string, phone?: string) => Promise<AuthUser>
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => api.getStoredUser<AuthUser>())

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      login: async (email, password) => {
        const res = await api.login(email, password)
        api.storeAuth(res.token, res.user)
        setUser(res.user)
        return res.user
      },
      register: async (name, email, password, phone) => {
        const res = await api.register(name, email, password, phone)
        api.storeAuth(res.token, res.user)
        setUser(res.user)
        return res.user
      },
      logout: () => {
        api.clearAuth()
        setUser(null)
      },
    }),
    [user],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
