import api from './axios'

export const uploadSAPExport = async (file) => {
  const formData = new FormData()
  formData.append('file', file)
  const response = await api.post('/api/ingest/sap/', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  })
  return response.data
}

export const uploadUtilityExport = async (file) => {
  const formData = new FormData()
  formData.append('file', file)
  const response = await api.post('/api/ingest/utility/', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  })
  return response.data
}

export const uploadTravelExport = async (file) => {
  const formData = new FormData()
  formData.append('file', file)
  const response = await api.post('/api/ingest/travel/', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  })
  return response.data
}
