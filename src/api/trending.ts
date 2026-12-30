import apiClient from "./client"
import type { TrendingResponse, TrendingTimeWindow } from "../types"

// TMDB 공식 Trending API 기반 "지금 뜨는 콘텐츠"
// time_window: "day"(일간) | "week"(주간)
export const getTrending = async (timeWindow: TrendingTimeWindow = "week"): Promise<TrendingResponse> => {
    const response = await apiClient.get<TrendingResponse>("/api/v1/trending", {
        params: { time_window: timeWindow }
    })
    return response.data
}
