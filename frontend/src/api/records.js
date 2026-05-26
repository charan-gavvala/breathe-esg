import api from './axios'

export const getEmissionRecords = async (params) => {
  const response = await api.get('/api/records/', { params })
  return response.data
}

export const updateEmissionRecord = async (id, payload) => {
  const response = await api.patch(`/api/records/${id}/`, payload)
  return response.data
}

export const approveEmissionRecord = async (id) => {
  const response = await api.post(`/api/records/${id}/approve/`)
  return response.data
}

export const flagEmissionRecord = async (id, flagReason) => {
  const response = await api.post(`/api/records/${id}/flag/`, { flag_reason: flagReason })
  return response.data
}

export const lockEmissionRecordsForAudit = async () => {
  const response = await api.post('/api/records/lock/')
  return response.data
}
