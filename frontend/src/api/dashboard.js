import api from './axios'

export const getDashboardSummary = async () => {
  const response = await api.get('/api/dashboard/summary/')
  return response.data
}

export const getDataSources = async (params) => {
  const response = await api.get('/api/datasources/', { params })
  return response.data
}
