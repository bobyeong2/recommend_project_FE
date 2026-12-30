import apiClient from "./client"
import type { Movie, MovieFilters } from "../types"

// 영화 목록 조회
// 백엔드 파라미터 : skip (건너뛸 개수), limit(가져올 최대 개수)
// skip = 0, limit = 20 -> 1page
// skip = 20, limit = 20 -> 2page

export const getMovies = async (skip = 0, limit = 20, filters: MovieFilters = {}): Promise<Movie[]> => {
    const response = await apiClient.get<Movie[]>("/api/v1/movies", {
        params: { skip, limit, ...filters }
        // param option : 객체를 URL 쿼리스트링으로 자동 변환
        // { skip:0, limit:20} => ?skip=0&limit=20
        // filters의 undefined 값은 axios가 쿼리스트링에서 알아서 제외함
    })
    return response.data
}

export const getMovie = async (id: number): Promise<Movie> => {
    const response = await apiClient.get<Movie>(`/api/v1/movies/${id}`)
    return response.data
}

// 영화 검색
export const searchMovies = async(
    q: string,
    skip = 0,
    limit = 20,
    filters: MovieFilters = {}
): Promise<Movie[]> => {
    const response = await apiClient.get<Movie[]>("/api/v1/movies/search", {
        params: { q, skip, limit, ...filters }
    })
    return response.data
}

// 필터 드롭다운에 쓸 장르 목록
export const getGenres = async (): Promise<string[]> => {
    const response = await apiClient.get<string[]>("/api/v1/movies/genres")
    return response.data
}