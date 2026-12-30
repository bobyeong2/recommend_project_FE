import type { AuthToken } from '../types'
import axios from 'axios'

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000').replace(/\/+$/, '')

// axios.create() = 공통 설정이 적용된 axios 인스턴스를 생성
// 모든 API 요청마다 baseURL, header를 반복할 필요가 없어짐
const apiClient = axios.create({
    baseURL: API_BASE_URL,
    headers:{
        'Content-Type':'application/json',
    }
})

// 요청 인터셉터 (req interceptor)
// 모든 요청이 서버로 나가기 전 실행
// 역할 : localStorage에 저장된 JWT 토큰을 요청 헤더에 자동으로 붙여주기
apiClient.interceptors.request.use(
    (config) => {
        const request = config as typeof config & { _retry?: boolean; _session?: number }
        if (request._retry) return config
        request._session = session
        const token = localStorage.getItem("access_token")

        if (token) {
            // Fastapi의 httpbearer가 기대하는 형식 : "bearer {토큰}"
            config.headers.Authorization = `bearer ${token}`
        }
        return config
    },
    (error) => { throw error },
    { synchronous: true }
)

// 동시에 여러 요청이 401을 받아도 refresh는 단 한 번만 실행되도록 공유하는
// in-flight 프라미스. refresh token이 1회용 로테이션이라, 각 요청이 독립적으로
// refresh를 호출하면 먼저 도착한 요청만 성공하고 나머지는 이미 소비된 토큰으로
// 실패 -> 불필요한 강제 로그아웃이 발생했음 (과거 버그)
let session = 0
let rotation: { input: string; output: AuthToken } | null = null
let refreshPromise: { input: string; promise: Promise<AuthToken | null> } | null = null

export const resetAuthSession = () => {
    session++
    rotation = null
    refreshPromise = null
}

const isCurrent = (pair: AuthToken) =>
    localStorage.getItem("access_token") === pair.access_token &&
    localStorage.getItem("refresh_token") === pair.refresh_token

export const captureAuthSession = () => {
    const id = session
    const access = localStorage.getItem("access_token")
    const refresh = localStorage.getItem("refresh_token")
    return () => id === session && (
        (access === localStorage.getItem("access_token") && refresh === localStorage.getItem("refresh_token")) ||
        (rotation?.input === access && isCurrent(rotation.output))
    )
}

const refreshTokens = (input: string, refreshToken: string) => {
    if (refreshPromise?.input === input) return refreshPromise.promise

    const stillCurrent = captureAuthSession()
    const promise: Promise<AuthToken | null> = axios
        .post<AuthToken>(`${API_BASE_URL}/api/v1/auth/refresh`, { refresh_token: refreshToken })
        .then(({ data }) => {
            if (refreshPromise?.promise !== promise || !stillCurrent()) return null
            localStorage.setItem("access_token", data.access_token)
            localStorage.setItem("refresh_token", data.refresh_token)
            rotation = { input, output: data }
            return data
        })
        .finally(() => {
            if (refreshPromise?.promise === promise) refreshPromise = null
        })
    refreshPromise = { input, promise }
    return promise
}

// 로그인/회원가입은 "미인증 상태에서 자격 증명이 틀렸다"는 의미의 401을 정상적으로
// 반환하는 엔드포인트라, refresh 시도나 /login 강제 이동 대상이 아님 (잘못된
// 비밀번호 입력 시에도 로그인 페이지가 리로드되며 에러 메시지가 사라지는 버그 방지)
const SKIP_REFRESH_PATHS = ["/auth/login", "/auth/register"]

const shouldSkipRefresh = (url?: string) =>
    !!url && SKIP_REFRESH_PATHS.some((path) => url.includes(path))

// 요청 바디에 refresh_token이 포함돼 있으면(예: 로그아웃) 최신 토큰으로 갱신함.
// 그렇지 않으면, 재시도 시점에 요청이 들고 있던 refresh_token이 방금 로테이션으로
// 폐기된 토큰이라 "로그아웃했는데 새로 발급된 refresh token은 여전히 살아있는"
// 상태가 될 수 있었음 (과거 버그)
const withFreshRefreshToken = (data: unknown, newRefreshToken: string): unknown => {
    if (typeof data === "string") {
        try {
            const parsed = JSON.parse(data)
            if (parsed && typeof parsed === "object" && "refresh_token" in parsed) {
                return JSON.stringify({ ...parsed, refresh_token: newRefreshToken })
            }
        } catch {
            // JSON이 아니면 그대로 둠
        }
        return data
    }
    if (data && typeof data === "object" && "refresh_token" in (data as Record<string, unknown>)) {
        return { ...(data as Record<string, unknown>), refresh_token: newRefreshToken }
    }
    return data
}

// 응답 인터셉터(res interceptor)
// 모든 응답을 받은 후 실행
// 역할 : 토큰 만료(401) 시 자동으로 refresh token으로 재발급 시도
apiClient.interceptors.response.use(
    (response) => response, // 성공은 그대로 반환

    async (error) => {
        const originalRequest = error.config

        // 401 발생 시 retry
        // _retry: 무한 재시도 방지 플래그
        if (
            error.response?.status === 401 &&
            !originalRequest._retry &&
            !shouldSkipRefresh(originalRequest?.url)
        ) {
            originalRequest._retry = true

            const previousAuthHeader = originalRequest.headers?.Authorization
            const currentAccessToken = localStorage.getItem("access_token")
            if (originalRequest._session !== session || !currentAccessToken) throw error

            const replay = (pair: AuthToken) => {
                if (originalRequest._session !== session || !isCurrent(pair)) throw error
                originalRequest.headers.Authorization = `bearer ${pair.access_token}`
                originalRequest.data = withFreshRefreshToken(originalRequest.data, pair.refresh_token)
                return apiClient(originalRequest)
            }

            if (previousAuthHeader !== `bearer ${currentAccessToken}`) {
                if (!rotation || previousAuthHeader !== `bearer ${rotation.input}`) throw error
                return replay(rotation.output)
            }

            const refreshToken = localStorage.getItem("refresh_token")
            if (refreshToken) {
                const stillCurrent = captureAuthSession()
                let pair: AuthToken | null
                try {
                    pair = await refreshTokens(currentAccessToken, refreshToken)
                } catch {
                    if (!stillCurrent()) throw error
                    resetAuthSession()
                    localStorage.removeItem("access_token")
                    localStorage.removeItem("refresh_token")
                    window.location.href = '/login'
                    throw error
                }
                if (!pair) throw error
                return replay(pair)
            }
            window.location.href = '/login'
        }
        return Promise.reject(error)
    }
)

export default apiClient
