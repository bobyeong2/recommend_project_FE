import apiClient from './client'

const base = '/api/v1/recommendations/not-interested'

export const addNotInterested = async (movieId: number): Promise<void> => {
  await apiClient.post(`${base}/${movieId}`)
}

export const removeNotInterested = async (movieId: number): Promise<void> => {
  await apiClient.delete(`${base}/${movieId}`)
}

export const getNotInterestedIds = async (): Promise<number[]> => {
  const response = await apiClient.get<number[]>(`${base}/ids`)
  return response.data
}
