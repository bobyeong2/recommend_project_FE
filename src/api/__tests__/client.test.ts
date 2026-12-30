import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import axios from 'axios'
import apiClient, { shouldSkipRefresh, withFreshRefreshToken } from '../client'

describe('shouldSkipRefresh', () => {
  it('skips refresh handling for login', () => {
    expect(shouldSkipRefresh('/api/v1/auth/login')).toBe(true)
  })

  it('skips refresh handling for register', () => {
    expect(shouldSkipRefresh('/api/v1/auth/register')).toBe(true)
  })

  it('does not skip refresh handling for other endpoints', () => {
    expect(shouldSkipRefresh('/api/v1/recommendations')).toBe(false)
    expect(shouldSkipRefresh('/api/v1/auth/logout')).toBe(false)
    expect(shouldSkipRefresh('/api/v1/auth/refresh')).toBe(false)
  })

  it('handles an undefined url safely', () => {
    expect(shouldSkipRefresh(undefined)).toBe(false)
  })
})

describe('withFreshRefreshToken', () => {
  it('replaces refresh_token in a plain object body', () => {
    const result = withFreshRefreshToken({ refresh_token: 'old' }, 'new')
    expect(result).toEqual({ refresh_token: 'new' })
  })

  it('replaces refresh_token in a JSON-stringified body (axios serializes before error.config.data is read)', () => {
    const result = withFreshRefreshToken(JSON.stringify({ refresh_token: 'old' }), 'new')
    expect(result).toBe(JSON.stringify({ refresh_token: 'new' }))
  })

  it('leaves a body without refresh_token untouched', () => {
    const body = { some_other_field: 1 }
    expect(withFreshRefreshToken(body, 'new')).toEqual(body)
  })

  it('leaves non-JSON string bodies untouched instead of throwing', () => {
    expect(withFreshRefreshToken('not json', 'new')).toBe('not json')
  })

  it('leaves undefined bodies (GET requests) untouched', () => {
    expect(withFreshRefreshToken(undefined, 'new')).toBeUndefined()
  })

  it('preserves other fields alongside refresh_token', () => {
    const result = withFreshRefreshToken({ refresh_token: 'old', extra: 'keep-me' }, 'new')
    expect(result).toEqual({ refresh_token: 'new', extra: 'keep-me' })
  })
})

describe('concurrent 401s share a single token refresh', () => {
  const originalAdapter = apiClient.defaults.adapter

  beforeEach(() => {
    localStorage.clear()
    localStorage.setItem('access_token', 'expired-access-token')
    localStorage.setItem('refresh_token', 'refresh-token-1')
  })

  afterEach(() => {
    apiClient.defaults.adapter = originalAdapter
    vi.restoreAllMocks()
  })

  // 과거 버그: refresh token이 1회용 로테이션인데 각 요청이 독립적으로 재발급을
  // 시도해서, 동시에 401을 받은 요청 중 하나만 성공하고 나머지는 강제 로그아웃됐음.
  it('calls /auth/refresh exactly once for two requests that 401 at the same time, and retries both', async () => {
    let refreshCallCount = 0
    const postSpy = vi.spyOn(axios, 'post').mockImplementation(async (url: string) => {
      if (url.includes('/auth/refresh')) {
        refreshCallCount++
        return { data: { access_token: 'new-access-token', refresh_token: 'new-refresh-token' } }
      }
      throw new Error(`unexpected axios.post: ${url}`)
    })

    // 매 요청마다 _retry가 아직 없으면 401, 재시도(= refresh 이후)면 성공하는 가짜 어댑터.
    // 실제 인터셉터 로직(apiClient.interceptors.*)을 그대로 통과시켜서, 여기서 검증하는
    // 건 재구현한 로직이 아니라 client.ts에 실제로 등록된 인터셉터의 동작 그 자체임.
    apiClient.defaults.adapter = async (config: any): Promise<any> => {
      if (!config._retry) {
        const error: any = new Error('Unauthorized')
        error.config = config
        error.response = { status: 401, data: {}, statusText: 'Unauthorized', headers: {}, config }
        throw error
      }
      return { data: { ok: true, auth: config.headers?.Authorization }, status: 200, statusText: 'OK', headers: {}, config }
    }

    const [r1, r2] = await Promise.all([
      apiClient.get('/api/v1/recommendations'),
      apiClient.get('/api/v1/movies'),
    ])

    expect(refreshCallCount).toBe(1)
    expect(r1.data.ok).toBe(true)
    expect(r2.data.ok).toBe(true)
    expect(r1.data.auth).toBe('bearer new-access-token')
    expect(r2.data.auth).toBe('bearer new-access-token')
    expect(localStorage.getItem('access_token')).toBe('new-access-token')

    postSpy.mockRestore()
  })
})
