import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { loginUser } from '../api/auth'
import { setAuthToken, registerAuthErrorCallback } from '../api/axios'

const AuthContext = createContext(null)

const decodeJWT = (token) => {
  try {
    const payloadSegment = token.split('.')[1]
    const base64 = payloadSegment.replace(/-/g, '+').replace(/_/g, '/')
    const jsonPayload = decodeURIComponent(
      window.atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    )
    return JSON.parse(jsonPayload)
  } catch (error) {
    return null
  }
}

export const AuthProvider = ({ children }) => {
  const [accessToken, setAccessToken] = useState(null)
  const [refreshToken, setRefreshToken] = useState(null)
  const [user, setUser] = useState(null)
  const [isAuthenticated, setIsAuthenticated] = useState(false)

  const logout = useCallback(() => {
    setAccessToken(null)
    setRefreshToken(null)
    setUser(null)
    setIsAuthenticated(false)
    setAuthToken(null)
  }, [])

  const login = async (username, password) => {
    // 1. Submit login payload
    const data = await loginUser(username, password)
    
    // 2. Decode claims from the access token
    const claims = decodeJWT(data.access)
    
    const sessionUser = {
      username,
      tenant_id: claims?.tenant_id || data.tenant_id,
      tenant_name: claims?.tenant_name || data.tenant_name,
    }

    // 3. Keep tokens and user in local React state
    setAccessToken(data.access)
    setRefreshToken(data.refresh)
    setUser(sessionUser)
    setIsAuthenticated(true)
    
    // 4. Inject token into Axios headers
    setAuthToken(data.access)
    return sessionUser
  }

  // Bind 401 callback to reset state automatically on session expiration
  useEffect(() => {
    registerAuthErrorCallback(() => {
      logout()
    })
  }, [logout])

  return (
    <AuthContext.Provider value={{ accessToken, refreshToken, user, isAuthenticated, login, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}

export default AuthContext
