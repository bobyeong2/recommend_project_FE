import { ref } from 'vue'
import type { AuthToken } from '../types'
import axios, { type AxiosError } from 'axios'

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000').replace(/\/+$/, '')

// axios.create() = 공통 설정이 적용된 axios 인스턴스를 생성
// 모든 API 요청마다 baseURL, header를 반복할 필요가 없어짐
const apiClient = axios.create({
    baseURL: API_BASE_URL,
    headers:{
        'Content-Type':'application/json',
    }
})

export const cookieConfig = { withCredentials: true, headers: { 'X-CSRF-Guard': '1' } }
export const accessToken = ref<string | null>(null)
let session = 0
let refreshPromise: Promise<AuthToken> | null = null

export const resetAuthSession = (token: string | null = null) => {
    session++
    refreshPromise = null
    accessToken.value = token
}

export const captureAuthSession = () => {
    const id = session
    return () => id === session
}

export const pendingRefresh = () => refreshPromise

// Use plain axios to prevent recursive refresh on a missing cookie.
export const refreshToken = () => {
    if (refreshPromise) return refreshPromise
    const current = captureAuthSession()
    const promise = axios.post<AuthToken>(
        API_BASE_URL + '/api/v1/auth/refresh', undefined, cookieConfig
    ).then(({ data }) => {
        if (current()) accessToken.value = data.access_token
        return data
    }).finally(() => {
        if (refreshPromise === promise) refreshPromise = null
    })
    refreshPromise = promise
    return promise
}

apiClient.interceptors.request.use(
    config => {
        const request = config as typeof config & { _session?: number }
        request._session = session
        if (accessToken.value) config.headers.Authorization = 'bearer ' + accessToken.value
        return config
    },
    error => { throw error },
    { synchronous: true }
)

apiClient.interceptors.response.use(
    response => response,
    async error => {
        const request = error.config
        if (error.response?.status !== 401 || !request || request._retry ||
            request._session !== session || !accessToken.value ||
            ['/auth/login', '/auth/register', '/auth/refresh'].some(path => request.url?.includes(path))) {
            throw error
        }
        request._retry = true
        // A late 401 may already have a newer access token in this session.
        if (request.headers.Authorization === 'bearer ' + accessToken.value) {
            try {
                await refreshToken()
            } catch (failure) {
                if (request._session !== session) throw error
                if ((failure as AxiosError).response?.status !== 401) throw failure
                resetAuthSession()
                window.location.href = '/login'
                throw error
            }
        }
        if (request._session !== session || !accessToken.value) throw error
        return apiClient(request)
    }
)

export default apiClient
