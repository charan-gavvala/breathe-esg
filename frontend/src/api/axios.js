import axios from 'axios'

let authToken = null
let onAuthErrorCallback = null

const api = axios.create({
  baseURL: '',
  timeout: 60000,
})

// Request interceptor: Inject Bearer token
api.interceptors.request.use(
  (config) => {
    if (authToken) {
      config.headers.Authorization = `Bearer ${authToken}`
    }
    return config
  },
  (error) => Promise.reject(error)
)

// Response interceptor: Capture 401s
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      // Clear token and fire error callback to redirect to login
      authToken = null
      if (onAuthErrorCallback) {
        onAuthErrorCallback()
      }
    }
    return Promise.reject(error)
  }
)

export const setAuthToken = (token) => {
  authToken = token
}

export const registerAuthErrorCallback = (callback) => {
  onAuthErrorCallback = callback
}

export default api
