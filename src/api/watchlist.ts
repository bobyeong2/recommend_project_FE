import apiClient from './client'
import type { WatchlistItem } from '../types'

export const getWatchlist = async (skip = 0, limit = 20): Promise<WatchlistItem[]> => {
  const response = await apiClient.get<WatchlistItem[]>('/api/v1/watchlist', {
    params: { skip, limit },
  })
  return response.data
}

// 영화 그리드에서 하트 표시용 - movie_id 목록만 가볍게 가져옴
export const getWatchlistIds = async (): Promise<number[]> => {
  const response = await apiClient.get<number[]>('/api/v1/watchlist/ids')
  return response.data
}

export const addToWatchlist = async (movieId: number): Promise<WatchlistItem> => {
  const response = await apiClient.post<WatchlistItem>(`/api/v1/watchlist/${movieId}`)
  return response.data
}

export const removeFromWatchlist = async (movieId: number): Promise<void> => {
  await apiClient.delete(`/api/v1/watchlist/${movieId}`)
}
