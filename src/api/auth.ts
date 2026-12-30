import apiClient from './client'
import type { AuthToken,User } from '../types'

// 회원 가입
// user create schemas : email, username, pwd, fullname(option)
export const register = async (data:{
    email : string
    username : string
    password : string
    fullname? : string // ? field -> 옵션
}): Promise<User> => {
    // 회원가입 응답 -> UserResponse
    const response = await apiClient.post<User>('api/v1/auth/register',data)
    return response.data
}

// 로그인
export const login = async (data:{
    email: string
    password:string
}): Promise<AuthToken> => {
    const response = await apiClient.post<AuthToken>('/api/v1/auth/login',data)
    return response.data
}

// 토큰 갱신
// refresh token을 사용해 새로운 access token을 생성
export const refreshToken = async (refresh_token: string): Promise<AuthToken> => {
    const response = await apiClient.post<AuthToken>('api/v1/auth/refresh',{
        refresh_token,
    })
    return response.data
}

// 내 정보 조회
export const getMe = async (): Promise<User> => {
    const response = await apiClient.get<User>('/api/v1/auth/me')
    return response.data
}

// 로그아웃
// 백엔드에 로그아웃 요청 (refresh_token도 함께 보내야 서버가 그것도 무효화함 -
// 안 보내면 access token만 blacklist되고 refresh token은 만료 시한까지 유효하게 남음)
// 클라이언트 토큰삭제 -> store에서 처리함

export const logout = async (): Promise<void> => {
    const refresh_token = localStorage.getItem('refresh_token')
    await apiClient.post('/api/v1/auth/logout', refresh_token ? { refresh_token } : {})
}

// 비밀번호 재설정 요청 (이메일로 링크 발송) - 가입 여부와 무관하게 항상 같은
// 메시지가 오므로, 응답을 성공/실패로 구분해 보여주지 않음
export const requestPasswordReset = async (email: string): Promise<{ message: string }> => {
    const response = await apiClient.post('/api/v1/auth/password-reset/request', { email })
    return response.data
}

export const confirmPasswordReset = async (
    token: string,
    new_password: string
): Promise<{ message: string }> => {
    const response = await apiClient.post('/api/v1/auth/password-reset/confirm', { token, new_password })
    return response.data
}

// 이메일 인증 메일 재전송 (로그인 필요)
export const requestEmailVerification = async (): Promise<{ message: string }> => {
    const response = await apiClient.post('/api/v1/auth/email-verify/request')
    return response.data
}

export const confirmEmailVerification = async (token: string): Promise<{ message: string }> => {
    const response = await apiClient.post('/api/v1/auth/email-verify/confirm', { token })
    return response.data
}



